import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BIBLE_BOOKS, BOOK_CHAPTERS, DEUTEROCANON_BOOKS } from '@/domain/bible/books'
import { chapterStarts } from '@/domain/bible/chapters'
import type { BibleBook, BibleIndex } from '@/services/bible'

const read = <T>(path: string) => JSON.parse(readFileSync(`public/bible/${path}.json`, 'utf8')) as T

/** Where the readings of a book do not say each of its verses once, in order, or do not lead to each of its chapters. */
function planProblems(book: BibleBook): string[] {
  const at = new Map(book.v.map(([c, v], i) => [`${c}:${v}`, i]))
  let next = 0
  for (const [fc, fv, tc, tv] of book.r) {
    if (at.get(`${fc}:${fv}`) !== next) return [`${book.b} ${fc}:${fv}`]
    next = (at.get(`${tc}:${tv}`) ?? -1) + 1
  }
  const chapters = chapterStarts(book.r).map((start) => start.chapter)
  return next === book.v.length && chapters.join() === [...new Set(book.v.map(([c]) => c))].join() ? [] : [`${book.b}: end`]
}

// The whole Bible is there, in both languages (DECISIONS #184). The Gdańsk Bible divides some chapters differently and
// its edition joins a few verses, so it has 29 verse numbers fewer than the KJV, with the same content.
describe.each([
  ['kjv', 31_102],
  ['pbg', 31_073],
] as const)('the shipped Bible: %s', (translation, verses) => {
  const books = BIBLE_BOOKS.map((code) => read<BibleBook>(`${translation}/${code}`))

  it('holds every book, chapter and verse', () => {
    expect(read<BibleIndex>(`${translation}/index`).books.map((book) => book.b)).toEqual([...BIBLE_BOOKS])
    expect(books.reduce((sum, book) => sum + book.v.length, 0)).toBe(verses)
    const problems = books.flatMap((book) => {
      const chapters = new Map<number, number[]>()
      for (const [chapter, verse] of book.v) chapters.set(chapter, [...(chapters.get(chapter) ?? []), verse])
      return [
        ...(chapters.size === BOOK_CHAPTERS[book.b as keyof typeof BOOK_CHAPTERS] ? [] : [`${book.b}: ${chapters.size} chapters`]),
        ...[...chapters].flatMap(([chapter, list]) => (list.every((verse, i) => verse === i + 1) ? [] : [`${book.b} ${chapter}: a gap`])),
        ...book.v.filter(([, , text]) => !/\p{L}/u.test(text) || /THE END|\d/.test(text)).map(([c, v]) => `${book.b} ${c}:${v}: text`),
      ]
    })
    expect(problems).toEqual([])
  })

  it('reads every verse once, in order, and leads to every chapter', () => {
    expect(books.flatMap(planProblems)).toEqual([])
  })
})

// The deuterocanonical books (DECISIONS #186): the KJV follows the Greek, Wujek the Latin, so their verses differ in number.
describe.each([
  ['kjv', { TOB: 244, JDT: 339, ESG: 105, WIS: 436, SIR: 1393, BAR: 213, DAG: 174, '1MA': 924, '2MA': 555 }],
  ['pbg', { TOB: 298, JDT: 345, ESG: 108, WIS: 439, SIR: 1589, BAR: 212, DAG: 174, '1MA': 928, '2MA': 558 }],
] as const)('the shipped deuterocanonical books: %s', (translation, verses) => {
  const books = DEUTEROCANON_BOOKS.map((code) => read<BibleBook>(`${translation}/${code}`))

  it('hold every chapter and verse, and only words', () => {
    expect(read<BibleIndex>(`${translation}/index`).deuterocanon?.books.map((book) => [book.b, book.readings])).toEqual(books.map((book) => [book.b, book.r.length]))
    expect(Object.fromEntries(books.map((book) => [book.b, book.v.length]))).toEqual(verses)
    // The additions to Esther begin at 10:4 and those to Daniel at 3:24, 13:1 and 14:1; every other chapter at its first verse.
    const start = (code: string, chapter: number) => (code === 'ESG' && chapter === 10 ? 4 : code === 'DAG' && chapter === 3 ? 24 : 1)
    const problems = books.flatMap((book) => {
      const chapters = new Map<number, number[]>()
      for (const [chapter, verse] of book.v) chapters.set(chapter, [...(chapters.get(chapter) ?? []), verse])
      return [
        ...[...chapters].flatMap(([chapter, list]) => (list.every((verse, i) => verse === start(book.b, chapter) + i) ? [] : [`${book.b} ${chapter}: a gap`])),
        ...book.v.filter(([, , text]) => !/\p{L}/u.test(text) || /[\d\\*[\]]/.test(text)).map(([c, v]) => `${book.b} ${c}:${v}: text`),
      ]
    })
    expect(problems).toEqual([])
    const chaptersOf = (code: string) => [...new Set(books.find((book) => book.b === code)!.v.map(([c]) => c))]
    expect([chaptersOf('ESG'), chaptersOf('DAG')]).toEqual([[10, 11, 12, 13, 14, 15, 16], [3, 13, 14]])
  })

  it('are read once, in order, and no reading runs from one story of Daniel into the next', () => {
    expect(books.flatMap(planProblems)).toEqual([])
    expect(books.find((book) => book.b === 'DAG')!.r.filter(([from, , to]) => from !== to)).toEqual([])
  })
})
