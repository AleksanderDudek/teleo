import { db } from '@/db/schema'
import type { DeviceBackupRow, FolderProblem } from '@/db/types'
import { createBackupKey, dailyFileName, deviceCopiesToDelete, packText, replacesCopy, sealBackup, summarizeBackup } from '@/domain/backup'
import { dayKeyFor } from '@/domain/time/dayKey'
import { FolderError, listFolder, mayWrite, removeFromFolder, writeToFolder } from '@/lib/backupFolder'
import { download } from '@/lib/download'
import { backupFileName, changedSince, exportBackup, markBackupDone } from './backup'

/** A folder's file of the day follows the practice, at most this often; downloads pile up, so they come weekly. */
export const FOLDER_COPY_GAP_MS = 10 * 60_000
export const DOWNLOAD_COPY_GAP_MS = 7 * 86_400_000

export const readDeviceBackup = (): Promise<DeviceBackupRow | undefined> => db.deviceBackup.get('device')

interface EnableOptions {
  /** Absent: files anyone with the device can read. */
  password?: string
  iterations?: number
  now?: number
}

/** Switches the copies on with a first one; nothing is stored when that one cannot be written. */
export async function enableDeviceBackup(target: { folder: FileSystemDirectoryHandle } | 'downloads', options: EnableOptions = {}): Promise<void> {
  const now = options.now ?? Date.now()
  const backupKey = options.password ? await createBackupKey(options.password, { iterations: options.iterations }) : undefined
  await write(
    {
      key: 'device',
      ...(target === 'downloads' ? { kind: 'downloads' } : { kind: 'folder', folder: target.folder }),
      files: [],
      ...(backupKey ? { backupKey } : {}),
      enabledAt: now,
    },
    now,
    { first: true },
  )
}

async function write(row: DeviceBackupRow, now: number, { first = false } = {}): Promise<void> {
  const file = await exportBackup(now)
  // Everything was deleted while it was being read: an empty copy must not replace the good one.
  if (!first && !(await readDeviceBackup())) return
  const day = dayKeyFor(now, 0)
  const summary = summarizeBackup(file.data)
  const text = JSON.stringify(row.backupKey ? await sealBackup(file, row.backupKey, { gzip: true }) : file)
  let { files } = row
  if (row.kind === 'folder' && row.folder) {
    const taken = (await listFolder(row.folder)).map(({ id }) => id)
    const fuller = !!row.summary && !replacesCopy({ day, summary }, { day, summary: row.summary })
    const name = dailyFileName({ day, sealed: !!row.backupKey, written: fuller ? [] : files, taken })
    await writeToFolder(row.folder, name, text)
    files = [...files.filter((other) => other !== name), name]
  } else if (row.backupKey) {
    download(new Blob([text], { type: 'application/json' }), backupFileName(now, true))
  } else {
    download(new Blob([await packText(text)], { type: 'application/gzip' }), `${backupFileName(now)}.gz`)
  }
  // The time the data was read: what is said while the file is being written counts as changed.
  const { snoozedAt: _, problem: __, ...rest } = row
  const saved = { ...rest, files, summary, lastBackupAt: now }
  // Switched off or wiped while the file was being written: it stays off.
  await db.transaction('rw', db.deviceBackup, async () => {
    if (first || (await db.deviceBackup.get('device'))) await db.deviceBackup.put(saved)
  })
  await markBackupDone(now)
  if (row.folder) await tidy(row.folder, files)
}

/** Deletes this device's old files, once the new one is there. Files it did not write are the user's: never touched. */
async function tidy(folder: FileSystemDirectoryHandle, files: string[]): Promise<void> {
  try {
    const own = (await listFolder(folder)).filter(({ id }) => files.includes(id))
    const old = new Set(deviceCopiesToDelete(own).map(({ id }) => id))
    for (const name of old) await removeFromFolder(folder, name)
    await db.deviceBackup.update('device', { files: files.filter((name) => !old.has(name) && own.some(({ id }) => id === name)) })
  } catch (error) {
    console.warn('[teleo] old files stay until the next copy', error)
  }
}

let writing: Promise<void> | undefined

const writeOnce = (row: DeviceBackupRow, now: number): Promise<void> => {
  writing ??= write(row, now).finally(() => (writing = undefined))
  return writing
}

/** Writes a copy now, straight from a tap: the browser may ask again whether Teleo may use the folder. */
export async function backUpToDevice(now = Date.now()): Promise<void> {
  const row = await readDeviceBackup()
  if (!row) throw new FolderError('failed')
  if (row.folder && !(await mayWrite(row.folder, { ask: true }))) throw new FolderError('permission')
  await writeOnce(row, now)
}

/** The copy nobody asks for. What stops it is remembered, so Today can say so. */
export async function autoBackUpToDevice(now = Date.now()): Promise<boolean> {
  const row = await readDeviceBackup()
  if (!row) return false
  const gap = row.kind === 'folder' ? FOLDER_COPY_GAP_MS : DOWNLOAD_COPY_GAP_MS
  if (now - (row.lastBackupAt ?? 0) < gap || !(await changedSince(row.lastBackupAt))) return false
  try {
    if (row.folder && !(await mayWrite(row.folder))) throw new FolderError('permission')
    await writeOnce(row, now)
    return true
  } catch (error) {
    const problem: FolderProblem = error instanceof FolderError ? error.code : 'failed'
    if (problem !== 'permission') console.warn('[teleo] automatic copy not written', error)
    if (row.problem !== problem) await db.deviceBackup.update('device', { problem })
    return false
  }
}

/**
 * Points the copies at another folder (the old one is gone, full, or refuses), with a first copy there. The password
 * stays; the old folder's files stay where they are and are no longer this device's to write over.
 */
export async function replaceDeviceFolder(folder: FileSystemDirectoryHandle, now = Date.now()): Promise<void> {
  for (;;) {
    // A copy already on its way finishes into the old folder first; joining it would leave the new folder empty.
    while (writing) await writing.catch(() => undefined)
    const row = await readDeviceBackup()
    if (!row) throw new FolderError('failed')
    if (writing) continue
    writing = write({ ...row, kind: 'folder', folder, files: [] }, now).finally(() => (writing = undefined))
    return writing
  }
}

/** Stops the copies; the files already saved stay. */
export async function disableDeviceBackup(): Promise<void> {
  await db.deviceBackup.clear()
}
