import { describe, expect, it } from 'vitest'
import { backupNotice, type BackupNoticeInput } from './notice'

const DAY = 86_400_000
const now = 100 * DAY
const ago = (days: number) => now - days * DAY
const notice = (input: Partial<BackupNoticeInput>) => backupNotice({ now, hasActivity: true, installedAt: ago(50), persisted: true, ...input })

describe('backupNotice (DECISIONS #171)', () => {
  it('says nothing before there is anything to lose', () => {
    expect(notice({ hasActivity: false, persisted: false })).toBeNull()
  })

  it('reminds first after three days, then a week after each backup', () => {
    expect(notice({ installedAt: ago(2) })).toBeNull()
    expect(notice({ installedAt: ago(3) })).toBe('due')
    expect(notice({ lastBackupAt: ago(6) })).toBeNull()
    expect(notice({ lastBackupAt: ago(7) })).toBe('due')
  })

  it('warns at once when the browser may delete the data, unless a backup is fresh', () => {
    expect(notice({ installedAt: now, persisted: false })).toBe('unprotected')
    expect(notice({ persisted: false, lastBackupAt: ago(1) })).toBeNull()
    expect(notice({ installedAt: now, persisted: undefined })).toBeNull()
  })

  it('keeps quiet for a week after "Later"', () => {
    expect(notice({ snoozedAt: ago(6), persisted: false })).toBeNull()
    expect(notice({ snoozedAt: ago(8) })).toBe('due')
  })

  it('with a cloud copy asks only for the daily tap, and only when something changed', () => {
    expect(notice({ cloud: { changed: true, lastBackupAt: ago(2) }, persisted: false })).toBe('cloud')
    expect(notice({ cloud: { changed: true } })).toBe('cloud')
    expect(notice({ cloud: { changed: false, lastBackupAt: ago(9) } })).toBeNull()
    expect(notice({ cloud: { changed: true, lastBackupAt: ago(0.5) } })).toBeNull()
    expect(notice({ cloud: { changed: true, lastBackupAt: ago(3), snoozedAt: ago(0.5) } })).toBeNull()
  })

  it('trusts the copies that make themselves, and speaks up daily once something stops them', () => {
    const stopped = { problem: true, changed: true }
    expect(notice({ device: { problem: false, changed: true }, persisted: false })).toBeNull()
    expect(notice({ device: stopped })).toBe('folder')
    expect(notice({ device: { ...stopped, changed: false } })).toBeNull()
    expect(notice({ device: { ...stopped, snoozedAt: ago(0.5) } })).toBeNull()
    expect(notice({ device: { ...stopped, snoozedAt: ago(2) } })).toBe('folder')
  })
})
