import Dexie, { type EntityTable } from 'dexie'
import type { BackupSummary } from '@/domain/backup/summary'

/** A copy of all data kept in this browser (DECISIONS #173); its packed bytes are a row of their own, so lists stay light. */
export interface BrowserCopyRow {
  id: string
  createdAt: number
  /** The local day it was made. */
  day: string
  size: number
  summary: BackupSummary
}

/**
 * A database of its own: a damaged main database, a failed upgrade or a mistaken restore leaves it alone. The browser
 * still counts it as Teleo's, so clearing the site's data takes it too — files outside the browser are for that.
 */
class CopiesDB extends Dexie {
  declare copies: EntityTable<BrowserCopyRow, 'id'>
  declare contents: EntityTable<{ id: string; bytes: Uint8Array<ArrayBuffer> }, 'id'>

  constructor() {
    super('teleo-copies')
    this.version(1).stores({ copies: 'id, createdAt', contents: 'id' })
  }
}

export const copiesDb = new CopiesDB()

let cleared = 0
/** Grows with every clearing: a copy begun before one must not be stored after it. */
export const clearings = () => cleared

export async function clearBrowserCopies(): Promise<void> {
  cleared++
  await copiesDb.transaction('rw', copiesDb.copies, copiesDb.contents, async () => {
    await copiesDb.copies.clear()
    await copiesDb.contents.clear()
  })
}
