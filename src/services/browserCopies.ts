import { clearings, copiesDb, type BrowserCopyRow } from '@/db/copies'
import { deviceCopiesToDelete, hasProgress, packText, replacesCopy, summarizeBackup, unpackText } from '@/domain/backup'
import { dayKeyFor } from '@/domain/time/dayKey'
import { newId } from '@/lib/id'
import { changedSince, deviceSummary, exportBackup } from './backup'

/** At most this often; a day keeps one copy (DECISIONS #173). */
export const BROWSER_COPY_GAP_MS = 60 * 60_000

export const listBrowserCopies = (): Promise<BrowserCopyRow[]> => copiesDb.copies.orderBy('createdAt').reverse().toArray()

export async function readBrowserCopy(id: string): Promise<string> {
  const content = await copiesDb.contents.get(id)
  if (!content) throw new Error('This copy is gone')
  return unpackText(content.bytes)
}

/** Keeps a copy of all data in the browser when something changed; an empty device writes none. */
export async function autoCopyInBrowser(now = Date.now()): Promise<boolean> {
  const begun = clearings()
  const latest = (await listBrowserCopies())[0]
  if (latest && (now - latest.createdAt < BROWSER_COPY_GAP_MS || !(await changedSince(latest.createdAt)))) return false
  // Before reading everything: a new or emptied device has nothing to keep.
  if (!hasProgress(await deviceSummary())) return false
  const file = await exportBackup(now)
  const summary = summarizeBackup(file.data)
  const bytes = await packText(JSON.stringify(file))
  const copy: BrowserCopyRow = { id: newId(), createdAt: now, day: dayKeyFor(now, 0), size: bytes.length, summary }
  return copiesDb.transaction('rw', copiesDb.copies, copiesDb.contents, async () => {
    // "Delete everything" came while the data was being read.
    if (clearings() !== begun) return false
    const before = await copiesDb.copies.toArray()
    await copiesDb.copies.add(copy)
    await copiesDb.contents.add({ id: copy.id, bytes })
    const kept = before.filter((old) => !replacesCopy(copy, old))
    const keep = new Set([copy, ...kept].map(({ id }) => id))
    for (const { id } of deviceCopiesToDelete([copy, ...kept])) keep.delete(id)
    const gone = before.map(({ id }) => id).filter((id) => !keep.has(id))
    await copiesDb.copies.bulkDelete(gone)
    await copiesDb.contents.bulkDelete(gone)
    return true
  })
}
