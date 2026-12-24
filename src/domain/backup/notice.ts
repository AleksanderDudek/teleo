/** With a cloud copy the reminder is one tap, so it may come daily (DECISIONS #172). */
export const CLOUD_BACKUP_EVERY_MS = 86_400_000

/**
 * What Today says about the data: only `cloud` — the switched-on Drive copy is behind, one tap brings it up to date.
 * Everything else — no copy outside the browser, copies that stopped — is the protection ribbon's (DECISIONS #177):
 * one word in one place, not a card and a band saying the same thing.
 */
export type BackupNotice = 'cloud'

export interface BackupNoticeInput {
  now: number
  hasActivity: boolean
  /** The switched-on cloud copy: when it was last written, and whether anything changed since. */
  cloud?: { lastBackupAt?: number; snoozedAt?: number; changed: boolean }
}

export function backupNotice({ now, hasActivity, cloud }: BackupNoticeInput): BackupNotice | null {
  if (!hasActivity || !cloud) return null
  const within = (at: number | undefined) => at !== undefined && now - at < CLOUD_BACKUP_EVERY_MS
  return cloud.changed && !within(cloud.lastBackupAt) && !within(cloud.snoozedAt) ? 'cloud' : null
}
