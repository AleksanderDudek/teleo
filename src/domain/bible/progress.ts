import type { BibleMetricsLike } from '@/domain/gamification'
import { BIBLE_BOOKS, isBookCode, OLD_TESTAMENT_BOOKS, type BookCode } from './books'

/** The fields of a finished-reading row that progress needs. */
export interface BibleReadingLike {
  readingId: string
  translation: string
  book: string
  ofBook: number
}

/**
 * Bible challenge metrics: distinct readings, and books read to the end — a book counts once, in whichever
 * translation it was finished; testaments and the whole Bible follow from the books. `bookPercent` is each started
 * book's share read in the translation read furthest, in whole percent rounded down, so 100 means finished
 * (DECISIONS #165).
 */
export function bibleMetrics(rows: readonly BibleReadingLike[]): BibleMetricsLike {
  const readings = new Set(rows.map((row) => row.readingId))
  const perBook = new Map<string, { read: Set<string>; of: number }>()
  for (const row of rows) {
    const key = `${row.translation}.${row.book}`
    const entry = perBook.get(key) ?? { read: new Set<string>(), of: row.ofBook }
    entry.read.add(row.readingId)
    perBook.set(key, entry)
  }
  const books = new Set<string>()
  const bookPercent: Partial<Record<BookCode, number>> = {}
  for (const [key, { read, of }] of perBook) {
    const book = key.slice(key.indexOf('.') + 1)
    if (read.size >= of) books.add(book)
    if (!isBookCode(book) || of <= 0) continue
    const percent = Math.min(100, Math.floor((100 * read.size) / of))
    bookPercent[book] = Math.max(bookPercent[book] ?? 0, percent)
  }
  const all = (codes: readonly string[]) => (codes.every((code) => books.has(code)) ? 1 : 0)
  return {
    readings: readings.size,
    books: books.size,
    oldTestament: all(BIBLE_BOOKS.slice(0, OLD_TESTAMENT_BOOKS)),
    newTestament: all(BIBLE_BOOKS.slice(OLD_TESTAMENT_BOOKS)),
    whole: all(BIBLE_BOOKS),
    bookPercent,
  }
}

type BookReadings = ReadonlyArray<{ code: string; readings: number }>

/**
 * Where *Read next* leads with the deuterocanonical books beside the 66 (DECISIONS #186): on through them while the
 * reading finished last was one of theirs and any is left, otherwise on through the 66 from where those were left.
 * `finished`: the readings finished in one translation, latest first.
 */
export function continueReading(canon: BookReadings, deuterocanon: BookReadings, finished: readonly ReadingPosition[]): ReadingPosition | null {
  const read = new Set(finished.map(({ book, index }) => `${book}.${index}`))
  const among = (books: BookReadings) => finished.find(({ book }) => books.some(({ code }) => code === book))
  const last = among(deuterocanon)
  return (last && last === finished[0] ? nextReading(deuterocanon, read, last) : null) ?? nextReading(canon, read, among(canon))
}

export interface ReadingPosition {
  book: string
  index: number
}

/**
 * The next reading to offer: the first unread one after the reading finished last (reading on through the
 * Bible), wrapping around to any left behind; from the very beginning for a new reader. `read` holds
 * `BOOK.index` keys of one translation. `null` once everything is read.
 */
export function nextReading(
  books: ReadonlyArray<{ code: string; readings: number }>,
  read: ReadonlySet<string>,
  last: ReadingPosition | undefined,
): ReadingPosition | null {
  const order = books.flatMap(({ code, readings }) => Array.from({ length: readings }, (_, index) => ({ book: code, index })))
  const at = last ? order.findIndex((p) => p.book === last.book && p.index === last.index) : -1
  for (let step = 1; step <= order.length; step++) {
    const position = order[(at + step + order.length) % order.length]!
    if (!read.has(`${position.book}.${position.index}`)) return position
  }
  return null
}
