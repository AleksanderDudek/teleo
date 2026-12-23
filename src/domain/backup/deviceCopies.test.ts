import { describe, expect, it } from 'vitest'
import { dailyFileName, deviceBackupMode, isBackupFileName, replacesCopy } from './deviceCopies'
import { packText, unpackText } from './gzip'
import type { BackupSummary } from './summary'

const day = '2026-12-23'

describe('dailyFileName (DECISIONS #174)', () => {
  const name = (input: Partial<Parameters<typeof dailyFileName>[0]>) => dailyFileName({ day, sealed: false, written: [], taken: [], ...input })

  it('names the file after the day and goes on writing its own', () => {
    expect(name({})).toBe('teleo-backup-2026-12-23.json')
    expect(name({ sealed: true })).toBe('teleo-backup-2026-12-23-protected.json')
    expect(name({ written: ['teleo-backup-2026-12-23-2.json'], taken: ['teleo-backup-2026-12-23.json', 'teleo-backup-2026-12-23-2.json'] })).toBe(
      'teleo-backup-2026-12-23-2.json',
    )
  })

  it('never takes the name of a file it did not write', () => {
    expect(name({ taken: ['Teleo-Backup-2026-12-23.json', 'teleo-backup-2026-12-23-2.json'] })).toBe('teleo-backup-2026-12-23-3.json')
    expect(name({ written: ['teleo-backup-2026-12-22.json'], taken: ['teleo-backup-2026-12-22.json'] })).toBe('teleo-backup-2026-12-23.json')
  })

  it('does not put a sealed copy into a readable file', () => {
    expect(name({ sealed: true, written: ['teleo-backup-2026-12-23.json'] })).toBe('teleo-backup-2026-12-23-protected.json')
  })
})

it('knows its files from others', () => {
  expect(['teleo-backup-2026-12-23.json', 'teleo-backup-2026-12-23-2-protected.json'].every(isBackupFileName)).toBe(true)
  expect(['notes.json', 'teleo-backup-2026-12-23.json.crswap', 'teleo-backup-2026-12-23 (1).json'].some(isBackupFileName)).toBe(false)
})

it('keeps the older copy of a day when the newer one lost something', () => {
  const of = (sentences: number, on = day) => ({ day: on, summary: { sentences, activeDays: 1, lastActiveDay: day, xp: sentences, ownTexts: 0, achievements: 0, bibleReadings: 0 } satisfies BackupSummary })
  expect(replacesCopy(of(9), of(5))).toBe(true)
  expect(replacesCopy(of(1), of(5))).toBe(false)
  expect(replacesCopy(of(9), of(5, '2026-12-22'))).toBe(false)
})

it('saves by itself only where the browser can', () => {
  expect(deviceBackupMode({ picker: true, ios: false, inApp: false })).toBe('folder')
  expect(deviceBackupMode({ picker: false, ios: false, inApp: false })).toBe('downloads')
  expect(deviceBackupMode({ picker: false, ios: true, inApp: false })).toBe('manual')
  expect(deviceBackupMode({ picker: true, ios: false, inApp: true })).toBe('manual')
})

it('reads a packed copy and a plain one alike', async () => {
  const packed = await packText('Chwała Ojcu')
  expect([packed[0], packed[1]]).toEqual([0x1f, 0x8b])
  expect(await unpackText(packed)).toBe('Chwała Ojcu')
  expect(await unpackText(new TextEncoder().encode('{"a":1}'))).toBe('{"a":1}')
  await expect(unpackText(packed.slice(0, 12))).rejects.toBeInstanceOf(Error)
})
