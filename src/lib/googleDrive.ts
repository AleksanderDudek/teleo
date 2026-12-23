import { GOOGLE_CLIENT_ID } from '@/config/google'
import type { CloudCopy } from '@/domain/cloud/retention'

/*
 * Google Drive for the optional cloud backup (DECISIONS #172), straight from the browser: Google Identity Services gives
 * an access token (about an hour, kept in memory only — an app without a server gets no refresh token), and the Drive API
 * stores the files in Teleo's hidden app folder. The scope reaches that folder and nothing else on the user's Drive.
 */

const SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
const SCRIPT = 'https://accounts.google.com/gsi/client'
const API = 'https://www.googleapis.com/drive/v3'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files'
/** A token this close to its end is not used: an upload over a slow network must finish with it. */
const TOKEN_MARGIN_MS = 5 * 60_000

export type DriveErrorCode = 'offline' | 'popupBlocked' | 'cancelled' | 'denied' | 'signInNeeded' | 'driveFull' | 'failed'

export class DriveError extends Error {
  readonly code: DriveErrorCode
  constructor(code: DriveErrorCode, detail = '') {
    super(`Google Drive: ${code}${detail && ` (${detail})`}`)
    this.name = 'DriveError'
    this.code = code
  }
}

interface TokenResponse {
  access_token?: string
  expires_in?: number | string
  scope?: string
  error?: string
}
interface TokenClientConfig {
  client_id: string
  scope: string
  include_granted_scopes: boolean
  prompt?: string
  login_hint?: string
  callback: (response: TokenResponse) => void
  error_callback: (error: { type?: string }) => void
}
interface Oauth2 {
  initTokenClient: (config: TokenClientConfig) => { requestAccessToken: () => void }
}
const oauth2 = () => (globalThis as { google?: { accounts?: { oauth2?: Oauth2 } } }).google?.accounts?.oauth2

let loading: Promise<void> | undefined

/**
 * Loads Google's sign-in script — only once the user turns to the cloud backup, never at start-up. It has to be there
 * before the tap that signs in: browsers open the sign-in window only straight from a tap.
 */
export function loadSignIn(): Promise<void> {
  if (oauth2()) return Promise.resolve()
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT
    script.async = true
    script.onload = () => (oauth2() ? resolve() : reject(new DriveError('failed', 'sign-in script')))
    script.onerror = () => {
      script.remove()
      reject(new DriveError('offline', 'sign-in script'))
    }
    document.head.append(script)
  }).catch((error: unknown) => {
    loading = undefined // tried again on the next visit
    throw error
  })
  return loading
}

let token: { value: string; expiresAt: number } | undefined

export const signedIn = (now = Date.now()) => !!token && now < token.expiresAt
export const forgetToken = () => (token = undefined)

/** Opens Google's sign-in window; call straight from a tap, with the script loaded. `email` skips the account list. */
export function signIn(email?: string): Promise<void> {
  const api = oauth2()
  if (!api) return Promise.reject(new DriveError('failed', 'sign-in script not loaded'))
  return new Promise((resolve, reject) => {
    api
      .initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: SCOPE,
        include_granted_scopes: false,
        // A known account was already allowed: no screen beyond the window that opens and closes.
        ...(email ? { prompt: '', login_hint: email } : { prompt: 'select_account' }),
        callback: (response) => {
          if (response.error || !response.access_token) return reject(new DriveError(response.error === 'access_denied' ? 'denied' : 'failed', response.error))
          if (!response.scope?.split(' ').includes(SCOPE)) return reject(new DriveError('denied', 'scope'))
          token = { value: response.access_token, expiresAt: Date.now() + Number(response.expires_in ?? 0) * 1000 - TOKEN_MARGIN_MS }
          resolve()
        },
        error_callback: ({ type }) => reject(new DriveError(type === 'popup_failed_to_open' ? 'popupBlocked' : type === 'popup_closed' ? 'cancelled' : 'failed', type)),
      })
      .requestAccessToken()
  })
}

async function request(url: string, init: RequestInit = {}): Promise<Response> {
  if (!token || !signedIn()) throw new DriveError('signInNeeded')
  let response: Response
  try {
    response = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token.value}` } })
  } catch {
    throw new DriveError('offline')
  }
  if (response.ok) return response
  if (response.status === 401) {
    forgetToken()
    throw new DriveError('signInNeeded')
  }
  const detail = await response.text().catch(() => '')
  throw new DriveError(detail.includes('storageQuotaExceeded') ? 'driveFull' : 'failed', String(response.status))
}

interface DriveFile {
  id: string
  createdTime: string
  size?: string
}
const copyOf = (file: DriveFile): CloudCopy => ({ id: file.id, createdAt: Date.parse(file.createdTime), size: Number(file.size ?? 0) })

/** Teleo's copies on the user's Drive, newest first. */
export async function listCopies(): Promise<CloudCopy[]> {
  const copies: CloudCopy[] = []
  let pageToken: string | undefined
  do {
    const query = new URLSearchParams({ spaces: 'appDataFolder', pageSize: '100', fields: 'nextPageToken,files(id,createdTime,size)', ...(pageToken ? { pageToken } : {}) })
    const page = (await (await request(`${API}/files?${query}`)).json()) as { files?: DriveFile[]; nextPageToken?: string }
    copies.push(...(page.files ?? []).map(copyOf))
    pageToken = page.nextPageToken
  } while (pageToken)
  return copies.toSorted((a, b) => b.createdAt - a.createdAt)
}

/** Stores a new copy (a resumable upload: the file appears only once all of it arrived) and checks that it is whole. */
export async function uploadCopy(name: string, blob: Blob): Promise<CloudCopy> {
  const start = await request(`${UPLOAD}?uploadType=resumable&fields=id,createdTime,size`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'application/json' },
    body: JSON.stringify({ name, parents: ['appDataFolder'], mimeType: 'application/json' }),
  })
  const session = start.headers.get('Location')
  if (!session || new URL(session).origin !== new URL(UPLOAD).origin) throw new DriveError('failed', 'no upload address')
  const copy = copyOf((await (await request(session, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: await blob.arrayBuffer() })).json()) as DriveFile)
  if (!copy.id || copy.size !== blob.size) throw new DriveError('failed', 'incomplete upload')
  return copy
}

export const downloadCopy = async (id: string): Promise<string> => (await request(`${API}/files/${encodeURIComponent(id)}?alt=media`)).text()

export async function deleteCopy(id: string): Promise<void> {
  await request(`${API}/files/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

/** The signed-in account's address, to show which Drive holds the copies; undefined when Google does not say. */
export async function accountEmail(): Promise<string | undefined> {
  try {
    const about = (await (await request(`${API}/about?fields=user(emailAddress)`)).json()) as { user?: { emailAddress?: string } }
    return about.user?.emailAddress
  } catch {
    return undefined
  }
}
