/** The first reminder comes this soon after the install, then a week after every backup or "Later" (DECISIONS #171). */
export const FIRST_BACKUP_MS = 3 * 86_400_000
export const BACKUP_EVERY_MS = 7 * 86_400_000
/** With a cloud copy the reminder is one tap, so it may come daily. */
export const CLOUD_BACKUP_EVERY_MS = 86_400_000

/**
 * What Today says about the data: `cloud` — the cloud copy is behind, one tap brings it up to date; `unprotected` — the
 * browser may delete the data and there is no fresh backup; `due` — time for a backup.
 */
export type BackupNotice = 'cloud' | 'unprotected' | 'due'

export interface BackupNoticeInput {
  now: number
  hasActivity: boolean
  installedAt: number
  lastBackupAt?: number
  snoozedAt?: number
  /** `navigator.storage.persisted()`; undefined where the browser cannot tell (or has not answered yet). */
  persisted?: boolean
  /** The switched-on cloud copy: when it was last written, and whether anything changed since. */
  cloud?: { lastBackupAt?: number; snoozedAt?: number; changed: boolean }
}

export function backupNotice({ now, hasActivity, installedAt, lastBackupAt, snoozedAt, persisted, cloud }: BackupNoticeInput): BackupNotice | null {
  if (!hasActivity) return null
  const within = (at: number | undefined, ms: number) => at !== undefined && now - at < ms
  if (cloud) {
    const quiet = within(cloud.lastBackupAt, CLOUD_BACKUP_EVERY_MS) || within(cloud.snoozedAt, CLOUD_BACKUP_EVERY_MS)
    return cloud.changed && !quiet ? 'cloud' : null
  }
  if (within(lastBackupAt, BACKUP_EVERY_MS) || within(snoozedAt, BACKUP_EVERY_MS)) return null
  if (persisted === false) return 'unprotected'
  return lastBackupAt === undefined && within(installedAt, FIRST_BACKUP_MS) ? null : 'due'
}
