import type { FolderProblem } from '@/db/types'
import { isBackupFileName, TELEO_FOLDER, type DeviceCopy } from '@/domain/backup/deviceCopies'

/*
 * A folder on the user's device that Teleo may write to (DECISIONS #174): the File System Access API of Chrome and Edge,
 * on computers and on Android from version 132. The user picks a folder once; its handle is kept in IndexedDB. Inside it
 * everything stays in the subfolder `Teleo`, so the files are always found in one place.
 */

type Permission = 'granted' | 'denied' | 'prompt'

/** The parts missing from the DOM typings. */
type PermissionedHandle = FileSystemDirectoryHandle & {
  queryPermission?: (options: { mode: 'readwrite' }) => Promise<Permission>
  requestPermission?: (options: { mode: 'readwrite' }) => Promise<Permission>
  entries: () => AsyncIterable<[string, FileSystemHandle]>
}
type PickerWindow = Window & {
  showDirectoryPicker?: (options: { id: string; mode: 'readwrite'; startIn: 'documents' }) => Promise<FileSystemDirectoryHandle>
}

export class FolderError extends Error {
  readonly code: FolderProblem
  constructor(code: FolderProblem, cause?: unknown) {
    super(`Backup folder: ${code}`, { cause })
    this.name = 'FolderError'
    this.code = code
  }
}

const nameOf = (error: unknown) => (error instanceof Error || error instanceof DOMException ? error.name : '')

function asFolderError(error: unknown): FolderError {
  if (error instanceof FolderError) return error
  switch (nameOf(error)) {
    case 'NotAllowedError':
    case 'SecurityError':
      return new FolderError('permission', error)
    case 'NotFoundError':
      return new FolderError('missing', error)
    case 'QuotaExceededError':
      return new FolderError('full', error)
    default:
      return new FolderError('failed', error)
  }
}

async function guarded<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch (error) {
    throw asFolderError(error)
  }
}

export const canPickFolder = () => typeof window !== 'undefined' && typeof (window as PickerWindow).showDirectoryPicker === 'function'

/** The browser's folder window, straight from a tap; null when the user closed it. */
export async function pickFolder(): Promise<FileSystemDirectoryHandle | null> {
  try {
    return await (window as PickerWindow).showDirectoryPicker!({ id: 'teleo', mode: 'readwrite', startIn: 'documents' })
  } catch (error) {
    if (nameOf(error) === 'AbortError') return null
    throw asFolderError(error)
  }
}

/** Whether Teleo may write there now. `ask` opens the browser's question and needs a tap. */
export async function mayWrite(folder: FileSystemDirectoryHandle, { ask = false } = {}): Promise<boolean> {
  const handle = folder as PermissionedHandle
  const mode = { mode: 'readwrite' } as const
  try {
    const now = (await handle.queryPermission?.(mode)) ?? 'granted'
    return (now === 'prompt' && ask ? await handle.requestPermission?.(mode) : now) === 'granted'
  } catch (error) {
    throw asFolderError(error)
  }
}

const isTeleo = (folder: FileSystemDirectoryHandle) => folder.name.toLowerCase() === TELEO_FOLDER.toLowerCase()

/** Where the files are, for people: "Backups/Teleo". */
export const folderPath = (folder: FileSystemDirectoryHandle) => (isTeleo(folder) || !folder.name ? folder.name || TELEO_FOLDER : `${folder.name}/${TELEO_FOLDER}`)

const forWriting = async (folder: FileSystemDirectoryHandle) => (isTeleo(folder) ? folder : folder.getDirectoryHandle(TELEO_FOLDER, { create: true }))

/** The chosen folder's `Teleo`, or the folder itself when it has none (the files were moved, or it was picked directly). */
async function forReading(folder: FileSystemDirectoryHandle) {
  if (isTeleo(folder)) return folder
  try {
    return await folder.getDirectoryHandle(TELEO_FOLDER)
  } catch (error) {
    if (nameOf(error) === 'NotFoundError') return folder
    throw error
  }
}

/** The backups in the folder, newest first; other files are left out. */
export const listFolder = (folder: FileSystemDirectoryHandle): Promise<DeviceCopy[]> =>
  guarded(async () => {
    const copies: DeviceCopy[] = []
    for await (const [name, handle] of ((await forReading(folder)) as PermissionedHandle).entries()) {
      if (handle.kind !== 'file' || !isBackupFileName(name)) continue
      const file = await (handle as FileSystemFileHandle).getFile()
      copies.push({ id: name, createdAt: file.lastModified, size: file.size })
    }
    return copies.toSorted((a, b) => b.createdAt - a.createdAt)
  })

export const readFromFolder = (folder: FileSystemDirectoryHandle, name: string): Promise<File> =>
  guarded(async () => (await (await forReading(folder)).getFileHandle(name)).getFile())

/** Writes a whole file or none: the browser swaps the new content in only when it is closed. */
export const writeToFolder = (folder: FileSystemDirectoryHandle, name: string, text: string): Promise<void> =>
  guarded(async () => {
    const handle = await (await forWriting(folder)).getFileHandle(name, { create: true })
    const content = new Blob([text])
    const stream = await handle.createWritable()
    try {
      await stream.write(content)
      await stream.close()
    } catch (error) {
      await stream.abort().catch(() => undefined)
      throw error
    }
    if ((await handle.getFile()).size !== content.size) throw new FolderError('failed')
  })

export const removeFromFolder = (folder: FileSystemDirectoryHandle, name: string): Promise<void> =>
  guarded(async () => (await forWriting(folder)).removeEntry(name))
