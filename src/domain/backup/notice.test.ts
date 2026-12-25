import { describe, expect, it } from 'vitest'
import { backupNotice, type BackupNoticeInput } from './notice'

const DAY = 86_400_000
const now = 100 * DAY
const ago = (days: number) => now - days * DAY
const notice = (input: Partial<BackupNoticeInput>) => backupNotice({ now, hasActivity: true, ...input })

describe('backupNotice (DECISIONS #172, #177)', () => {
  it('says nothing without a cloud copy: the protection ribbon speaks for the rest', () => {
    expect(notice({})).toBeNull()
    expect(notice({ hasActivity: false, cloud: { changed: true } })).toBeNull()
  })

  it('with a cloud copy asks only for the daily tap, and only when something changed', () => {
    expect(notice({ cloud: { changed: true, lastBackupAt: ago(2) } })).toBe('cloud')
    expect(notice({ cloud: { changed: true } })).toBe('cloud')
    expect(notice({ cloud: { changed: false, lastBackupAt: ago(9) } })).toBeNull()
    expect(notice({ cloud: { changed: true, lastBackupAt: ago(0.5) } })).toBeNull()
    expect(notice({ cloud: { changed: true, lastBackupAt: ago(3), snoozedAt: ago(0.5) } })).toBeNull()
  })
})
