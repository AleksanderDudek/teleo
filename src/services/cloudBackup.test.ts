import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ALL_TABLES, db } from '@/db/schema'
import { decryptBackup, readBackupText } from '@/domain/backup'
import { downloadCopy, forgetToken, listCopies, signIn } from '@/lib/googleDrive'
import { resetDb } from '@/test/db'
import { importBackupJson, wipeAllData } from './backup'
import { autoBackUpToCloud, backUpToCloud, disableCloudBackup, enableCloudBackup, readCloudBackup } from './cloudBackup'
import { readSettings, updateAppSettings } from './settings'
import { createText } from './texts'

const FAST = { iterations: 1_000 }
const DRIVE = 'https://www.googleapis.com'

/** Google Drive in memory: lists, resumable uploads, downloads, deletes. */
function fakeDrive() {
  const files = new Map<string, { createdTime: string; content: string }>()
  const state = { files, status: 200, truncate: false, clock: Date.parse('2026-12-01T00:00:00Z') }
  const answer = (body: unknown, init?: ResponseInit) => new Response(typeof body === 'string' ? body : JSON.stringify(body), init)
  vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}) => {
    const url = new URL(input)
    const id = url.pathname.split('/')[4]
    expect(url.origin).toBe(DRIVE)
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer token')
    if (state.status !== 200) return answer({ error: { errors: [{ reason: state.status === 403 ? 'storageQuotaExceeded' : 'x' }] } }, { status: state.status })
    if (url.pathname.endsWith('/about')) return answer({ user: { emailAddress: 'someone@example.com' } })
    if (init.method === 'POST') {
      expect(JSON.parse(init.body as string).parents).toEqual(['appDataFolder'])
      return answer('', { headers: { Location: `${DRIVE}/upload/session` } })
    }
    if (init.method === 'PUT') {
      const content = Buffer.from(init.body as ArrayBuffer).toString()
      const file = { createdTime: new Date((state.clock += 60_000)).toISOString(), content }
      const newId = `f${files.size + 1}-${state.clock}`
      files.set(newId, file)
      return answer({ id: newId, createdTime: file.createdTime, size: String(content.length - (state.truncate ? 1 : 0)) })
    }
    if (init.method === 'DELETE') return answer(files.delete(id!) ? null! : '', { status: 200 })
    if (id) return answer(files.get(id)!.content)
    expect(url.searchParams.get('spaces')).toBe('appDataFolder')
    return answer({ files: [...files].map(([fileId, f]) => ({ id: fileId, createdTime: f.createdTime, size: String(f.content.length) })) })
  })
  return state
}

function stubSignIn(response: object = { access_token: 'token', expires_in: 3600, scope: 'https://www.googleapis.com/auth/drive.appdata' }) {
  vi.stubGlobal('google', {
    accounts: { oauth2: { initTokenClient: (config: { callback: (r: object) => void }) => ({ requestAccessToken: () => config.callback(response) }) } },
  })
}

let drive: ReturnType<typeof fakeDrive>
beforeEach(async () => {
  await resetDb()
  await updateAppSettings({ displayName: 'Anna' })
  await createText({ title: 'Moja modlitwa', type: 'prayer', lang: 'pl', splitMode: 'line', segments: ['Panie, dziękuję Ci za dziś.'] })
  drive = fakeDrive()
  stubSignIn()
  await signIn()
})
afterEach(() => {
  forgetToken()
  vi.unstubAllGlobals()
})

describe('the cloud copy (DECISIONS #172)', () => {
  it('stores only sealed data and brings everything back on an empty device with the password', async () => {
    await enableCloudBackup('hasło-123', FAST)
    const [copy] = await listCopies()
    const text = await downloadCopy(copy!.id)
    expect(text).not.toMatch(/Anna|modlitwa|hasło/)
    expect((await readCloudBackup())?.email).toBe('someone@example.com')
    expect((await readSettings()).meta.lastBackupAt).toBeGreaterThan(0)

    await wipeAllData()
    expect(await readCloudBackup()).toBeUndefined()
    const read = readBackupText(text)
    if (read.kind !== 'encrypted') throw new Error(read.kind)
    expect(await importBackupJson(await decryptBackup(read.envelope, 'hasło-123'))).toEqual({ ok: true })
    expect((await readSettings()).app.displayName).toBe('Anna')
    expect(await db.texts.toCollection().first()).toMatchObject({ title: 'Moja modlitwa' })
  })

  it('writes later copies with the kept key, without the password, and never exports that key', async () => {
    await enableCloudBackup('hasło-123', FAST)
    await backUpToCloud()
    expect(drive.files.size).toBe(2)
    const read = readBackupText([...drive.files.values()].at(-1)!.content)
    if (read.kind !== 'encrypted') throw new Error(read.kind)
    const json = await decryptBackup(read.envelope, 'hasło-123')
    expect(Object.keys(JSON.parse(json).data)).toEqual([...ALL_TABLES])
    expect(ALL_TABLES).not.toContain('cloudBackup')
  })

  it('stays off, and deletes nothing, when the first copy does not arrive whole', async () => {
    drive.truncate = true
    await expect(enableCloudBackup('hasło-123', FAST)).rejects.toMatchObject({ code: 'failed' })
    expect(await readCloudBackup()).toBeUndefined()
    expect((await readSettings()).meta.lastBackupAt).toBeUndefined()
  })

  it('says what went wrong: a full Drive, an ended sign-in', async () => {
    await enableCloudBackup('hasło-123', FAST)
    const before = (await readCloudBackup())?.lastBackupAt
    drive.status = 403
    await expect(backUpToCloud()).rejects.toMatchObject({ code: 'driveFull' })
    drive.status = 401
    await expect(backUpToCloud()).rejects.toMatchObject({ code: 'signInNeeded' })
    expect(await autoBackUpToCloud(Date.now() + 86_400_000)).toBe(false)
    expect((await readCloudBackup())?.lastBackupAt).toBe(before)
  })

  it('follows the practice by itself only when something changed and the last copy is not fresh', async () => {
    const now = Date.now()
    await enableCloudBackup('hasło-123', { ...FAST, now })
    expect(await autoBackUpToCloud(now + 60_000)).toBe(false)
    expect(await autoBackUpToCloud(now + 20 * 60_000)).toBe(false)
    await db.texts.toCollection().modify({ updatedAt: now + 5 * 60_000 })
    expect(await autoBackUpToCloud(now + 20 * 60_000)).toBe(true)
    expect(drive.files.size).toBe(2)
  })

  it('keeps five recent copies', async () => {
    await enableCloudBackup('hasło-123', FAST)
    for (let i = 0; i < 8; i++) await backUpToCloud()
    // The newest five and the newest older one of the month.
    expect(drive.files.size).toBe(6)
  })

  it('switches off with or without deleting the copies', async () => {
    await enableCloudBackup('hasło-123', FAST)
    await disableCloudBackup()
    expect(drive.files.size).toBe(1)
    expect(await readCloudBackup()).toBeUndefined()
    await signIn()
    await disableCloudBackup({ deleteCopies: true })
    expect(drive.files.size).toBe(0)
  })

  it('takes a sign-in without the Drive permission as a refusal', async () => {
    stubSignIn({ access_token: 'token', expires_in: 3600, scope: 'openid' })
    await expect(signIn()).rejects.toMatchObject({ code: 'denied' })
  })
})
