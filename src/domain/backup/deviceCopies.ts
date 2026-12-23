import { copiesToDelete, type CloudCopy } from '../cloud/retention'
import { compareSummaries, type BackupSummary } from './summary'

/*
 * Copies that make themselves on this device (DECISIONS #173–#174). Pure: what a file is called, which copies stay, and
 * which way of saving outside the browser this device has.
 */

/** The folder Teleo keeps its files in, inside the one the user chose. */
export const TELEO_FOLDER = 'Teleo'

/** A copy as a list shows it; in a folder the id is the file's name. */
export type DeviceCopy = CloudCopy

/** The newest copies, then the newest of each older month. */
export const KEEP_RECENT_HERE = 3
export const KEEP_MONTHS_HERE = 3

export const deviceCopiesToDelete = <T extends DeviceCopy>(copies: readonly T[]): T[] => copiesToDelete(copies, KEEP_RECENT_HERE, KEEP_MONTHS_HERE)

const FILE = /^teleo-backup-(\d{4}-\d{2}-\d{2})(?:-\d+)?(-protected)?\.json$/

export const isBackupFileName = (name: string): boolean => FILE.test(name)

/**
 * The file today's copy goes to: the one this device already wrote today, else a name nobody has taken. A file that
 * was there before — another browser's, or from before the data was lost — is never written over.
 */
export function dailyFileName({ day, sealed, written, taken }: { day: string; sealed: boolean; written: readonly string[]; taken: readonly string[] }): string {
  const own = written.findLast((name) => {
    const match = FILE.exec(name)
    return match?.[1] === day && !!match[2] === sealed
  })
  if (own) return own
  // Case-insensitively: Windows and macOS see one file where the names differ only in case.
  const used = new Set(taken.map((name) => name.toLowerCase()))
  for (let n = 1; ; n++) {
    const name = `teleo-backup-${day}${n > 1 ? `-${n}` : ''}${sealed ? '-protected' : ''}.json`
    if (!used.has(name)) return name
  }
}

/** A newer copy of the same day takes the older one's place, unless the older one holds something the newer has lost. */
export function replacesCopy(newer: { day: string; summary: BackupSummary }, older: { day: string; summary: BackupSummary }): boolean {
  const { older: ends, lessProgress } = compareSummaries(newer.summary, older.summary)
  return newer.day === older.day && !ends && !lessProgress
}

/**
 * `folder` — files write themselves to a folder the user chose once; `downloads` — a file goes to the downloads by
 * itself now and then; `manual` — only from a tap (iPhone and iPad, browsers built into other apps).
 */
export type DeviceBackupMode = 'folder' | 'downloads' | 'manual'

export function deviceBackupMode({ picker, ios, inApp }: { picker: boolean; ios: boolean; inApp: boolean }): DeviceBackupMode {
  if (ios || inApp) return 'manual'
  return picker ? 'folder' : 'downloads'
}
