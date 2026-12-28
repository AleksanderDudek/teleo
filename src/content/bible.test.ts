import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BIBLE_BOOKS, BOOK_CHAPTERS } from '@/domain/bible/books'
import { chapterStarts } from '@/domain/bible/chapters'
import type { BibleBook, BibleIndex } from '@/services/bible'

const read = <T>(path: string) => JSON.parse(readFileSync(`public/bible/${path}.json`, 'utf8')) as T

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
    const problems = books.flatMap((book) => {
      const at = new Map(book.v.map(([c, v], i) => [`${c}:${v}`, i]))
      let next = 0
      for (const [fc, fv, tc, tv] of book.r) {
        if (at.get(`${fc}:${fv}`) !== next) return [`${book.b} ${fc}:${fv}`]
        next = (at.get(`${tc}:${tv}`) ?? -1) + 1
      }
      const chapters = chapterStarts(book.r).map((start) => start.chapter)
      return next === book.v.length && chapters.length === new Set(book.v.map(([c]) => c)).size ? [] : [`${book.b}: end`]
    })
    expect(problems).toEqual([])
  })
})
