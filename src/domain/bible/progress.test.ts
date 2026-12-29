import { describe, expect, it } from 'vitest'
import { BIBLE_BOOKS, DEUTEROCANON_BOOKS } from './books'
import { bibleMetrics, continueReading, nextReading, type BibleReadingLike } from './progress'

const done = (book: string, index: number, ofBook: number, translation = 'kjv'): BibleReadingLike => ({ readingId: `${translation}.${book}.${index}`, translation, book, ofBook })

describe('bibleMetrics', () => {
  it('counts distinct readings and books read to the end in any translation', () => {
    const rows = [done('GEN', 0, 2), done('GEN', 1, 2), done('RUT', 0, 3), done('JUD', 0, 1, 'pbg'), done('JUD', 0, 1, 'pbg')]
    expect(bibleMetrics(rows)).toEqual({ readings: 4, books: 2, oldTestament: 0, newTestament: 0, whole: 0, bookPercent: { GEN: 100, RUT: 33, JUD: 100 } })
  })

  it('marks a testament and the whole Bible once every book is read', () => {
    const nt = BIBLE_BOOKS.slice(39).map((book) => done(book, 0, 1))
    expect(bibleMetrics(nt)).toMatchObject({ books: 27, newTestament: 1, oldTestament: 0, whole: 0 })
    const all = BIBLE_BOOKS.map((book, i) => done(book, 0, 1, i % 2 ? 'kjv' : 'pbg'))
    expect(bibleMetrics(all)).toMatchObject({ books: 66, oldTestament: 1, newTestament: 1, whole: 1 })
  })
})

describe('bibleMetrics: each book (DECISIONS #165)', () => {
  it('gives the share read of each book in whole percent, rounded down so only a finished book is 100', () => {
    const rows = [done('PSA', 0, 3), done('PSA', 1, 3), done('GEN', 0, 1000)]
    expect(bibleMetrics(rows).bookPercent).toEqual({ PSA: 66, GEN: 0 })
  })

  it('takes the translation read furthest, without adding translations together', () => {
    const rows = [done('MRK', 0, 4), done('MRK', 1, 4, 'pbg'), done('MRK', 2, 4, 'pbg'), done('MRK', 3, 4, 'pbg')]
    expect(bibleMetrics(rows).bookPercent).toEqual({ MRK: 75 })
  })

  it('ignores codes outside the canon and a book of no readings', () => {
    expect(bibleMetrics([done('XYZ', 0, 1), done('OBA', 0, 0)]).bookPercent).toEqual({})
  })
})

describe('nextReading', () => {
  const books = [
    { code: 'GEN', readings: 3 },
    { code: 'EXO', readings: 2 },
  ] as const
  it('starts at the beginning', () => {
    expect(nextReading(books, new Set(), undefined)).toEqual({ book: 'GEN', index: 0 })
  })

  it('continues after the reading finished last, skipping ones already read', () => {
    const read = new Set(['GEN.0', 'GEN.2'])
    expect(nextReading(books, read, { book: 'GEN', index: 0 })).toEqual({ book: 'GEN', index: 1 })
    expect(nextReading(books, new Set(['GEN.2']), { book: 'GEN', index: 2 })).toEqual({ book: 'EXO', index: 0 })
  })

  it('wraps around to readings left behind, and is null when everything is read', () => {
    expect(nextReading(books, new Set(['EXO.0', 'EXO.1', 'GEN.1']), { book: 'EXO', index: 1 })).toEqual({ book: 'GEN', index: 0 })
    expect(nextReading(books, new Set(['GEN.0', 'GEN.1', 'GEN.2', 'EXO.0', 'EXO.1']), { book: 'EXO', index: 1 })).toBeNull()
  })
})

describe('the deuterocanonical books beside the 66 (DECISIONS #186)', () => {
  const canon = [{ code: 'GEN', readings: 2 }, { code: 'EXO', readings: 1 }]
  const deuterocanon = [{ code: 'TOB', readings: 2 }, { code: 'JDT', readings: 1 }]
  const at = (book: string, index: number) => ({ book, index })

  it('neither completes nor holds back the whole Bible', () => {
    const extra = DEUTEROCANON_BOOKS.map((book) => done(book, 0, 1))
    expect(bibleMetrics(extra)).toMatchObject({ readings: 9, books: 9, oldTestament: 0, whole: 0, bookPercent: { TOB: 100, DAG: 100 } })
    expect(bibleMetrics(BIBLE_BOOKS.map((book) => done(book, 0, 1)))).toMatchObject({ oldTestament: 1, whole: 1 })
  })

  it('reads on where the reader is: through them, or through the 66', () => {
    expect(continueReading(canon, deuterocanon, [])).toEqual(at('GEN', 0))
    expect(continueReading(canon, deuterocanon, [at('TOB', 0), at('GEN', 0)])).toEqual(at('TOB', 1))
    expect(continueReading(canon, deuterocanon, [at('TOB', 1), at('TOB', 0)])).toEqual(at('JDT', 0))
    expect(continueReading(canon, deuterocanon, [at('GEN', 0), at('TOB', 0)])).toEqual(at('GEN', 1))
  })

  it('returns to the 66 where they were left once these are read, and never starts them by itself', () => {
    const all = [at('JDT', 0), at('TOB', 1), at('TOB', 0)]
    expect(continueReading(canon, deuterocanon, [...all, at('GEN', 0)])).toEqual(at('GEN', 1))
    expect(continueReading(canon, deuterocanon, [at('EXO', 0), at('GEN', 1), at('GEN', 0)])).toBeNull()
  })
})
