import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ALL_BOOKS, BIBLE_BOOKS, BIBLE_GROUPS, BIBLE_SECTIONS, BOOK_CHAPTERS, DEUTEROCANON_BOOKS, isAdditions, isBookCode, isDeuterocanonical, OLD_TESTAMENT_BOOKS, sectionOf } from './books'

describe('the books of the Bible (DECISIONS #165)', () => {
  it('counts 1 189 chapters, 929 in the Old Testament', () => {
    const chapters = BIBLE_BOOKS.map((book) => BOOK_CHAPTERS[book])
    expect(chapters.reduce((a, b) => a + b, 0)).toBe(1189)
    expect(chapters.slice(0, OLD_TESTAMENT_BOOKS).reduce((a, b) => a + b, 0)).toBe(929)
  })

  it('agrees with the chapters of the shipped translations', () => {
    for (const translation of ['kjv', 'pbg']) {
      const index = JSON.parse(readFileSync(`public/bible/${translation}/index.json`, 'utf8')) as Record<'books', Array<{ b: string; chapters: number }>> & { deuterocanon: { books: Array<{ b: string; chapters: number }> } }
      expect(Object.fromEntries([...index.books, ...index.deuterocanon.books].map((book) => [book.b, book.chapters]))).toEqual(BOOK_CHAPTERS)
    }
  })

  it('puts every book in exactly one division, in canon order', () => {
    expect(BIBLE_SECTIONS.flatMap((section) => section.books)).toEqual([...ALL_BOOKS])
    expect(sectionOf('PSA').id).toBe('wisdom')
    expect(sectionOf('REV').id).toBe('prophecy')
  })

  it('keeps the deuterocanonical books beside the 66 (DECISIONS #186)', () => {
    expect(BIBLE_BOOKS).toHaveLength(66)
    expect(DEUTEROCANON_BOOKS).toHaveLength(9)
    expect(DEUTEROCANON_BOOKS.every((book) => isBookCode(book) && isDeuterocanonical(book))).toBe(true)
    expect(BIBLE_BOOKS.some(isDeuterocanonical)).toBe(false)
    expect(ALL_BOOKS.filter(isAdditions)).toEqual(['ESG', 'DAG'])
  })

  it('gives every division of more than one book its own achievement group', () => {
    expect(BIBLE_GROUPS).toEqual(BIBLE_SECTIONS.filter((section) => section.books.length > 1).map((section) => section.id))
  })
})
