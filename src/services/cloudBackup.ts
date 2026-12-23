import { db } from '@/db/schema'
import type { CloudBackupRow } from '@/db/types'
import { createBackupKey, sealBackup } from '@/domain/backup'
import { copiesToDelete } from '@/domain/cloud/retention'
import { accountEmail, deleteCopy, DriveError, forgetToken, listCopies, signedIn, uploadCopy } from '@/lib/googleDrive'
import { backupFileName, exportBackup, markBackupDone } from './backup'

/** While signed in, copies follow the practice by themselves — at most this often. */
export const AUTO_BACKUP_GAP_MS = 10 * 60_000

export const readCloudBackup = (): Promise<CloudBackupRow | undefined> => db.cloudBackup.get('drive')

/** Whether anything was said or written since `since`. */
export async function changedSince(since = 0): Promise<boolean> {
  const [attempts, texts, readings, lessons] = await Promise.all([
    db.attempts.where('timestamp').above(since).count(),
    db.texts.where('updatedAt').above(since).count(),
    db.bibleReadings.count(),
    db.courseLessons.count(),
  ])
  // Readings and lessons are finished by saying them, so they only matter for a device that never made a copy.
  return attempts + texts > 0 || (since === 0 && readings + lessons > 0)
}

/**
 * Switches the cloud copy on for the signed-in account and writes the first one. Only the key made from the password is
 * kept, and it can only encrypt: a new phone needs the password. The row is stored once the copy is safely there.
 */
export async function enableCloudBackup(password: string, options: { iterations?: number; now?: number } = {}): Promise<void> {
  const now = options.now ?? Date.now()
  const [backupKey, email] = await Promise.all([createBackupKey(password, options), accountEmail()])
  const row: CloudBackupRow = { key: 'drive', backupKey, enabledAt: now, ...(email ? { email } : {}) }
  await write(row, now)
}

async function write(row: CloudBackupRow, now: number): Promise<void> {
  const sealed = await sealBackup(await exportBackup(now), row.backupKey, { gzip: true })
  await uploadCopy(backupFileName(now, true), new Blob([JSON.stringify(sealed)], { type: 'application/json' }))
  // The time the data was read: what is said during the upload counts as changed.
  const { snoozedAt: _, ...rest } = row
  await db.cloudBackup.put({ ...rest, lastBackupAt: now })
  await markBackupDone(now)
  try {
    for (const copy of copiesToDelete(await listCopies())) await deleteCopy(copy.id)
  } catch (error) {
    console.warn('[teleo] old cloud copies stay until the next backup', error)
  }
}

let writing: Promise<void> | undefined

/** Writes a copy now (one at a time: a second call waits for the first one's copy). */
export function backUpToCloud(now = Date.now()): Promise<void> {
  writing ??= (async () => {
    const row = await readCloudBackup()
    if (!row) throw new DriveError('failed', 'switched off')
    await write(row, now)
  })().finally(() => (writing = undefined))
  return writing
}

/** The copy nobody asks for: only while signed in, when something changed and the last one is not fresh. */
export async function autoBackUpToCloud(now = Date.now()): Promise<boolean> {
  if (!signedIn(now)) return false
  const row = await readCloudBackup()
  if (!row || now - (row.lastBackupAt ?? 0) < AUTO_BACKUP_GAP_MS || !(await changedSince(row.lastBackupAt))) return false
  await backUpToCloud(now)
  return true
}

export async function snoozeCloudBackup(now = Date.now()): Promise<void> {
  await db.cloudBackup.update('drive', { snoozedAt: now })
}

/** Switches the cloud copy off on this device; `deleteCopies` (signed in) also removes every copy from the Drive first. */
export async function disableCloudBackup({ deleteCopies = false } = {}): Promise<void> {
  if (deleteCopies) for (const copy of await listCopies()) await deleteCopy(copy.id)
  await db.cloudBackup.clear()
  forgetToken()
}
