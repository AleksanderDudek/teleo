/** The 66 books of the Protestant/KJV canon in order, with their USFM codes; the first 39 are the Old Testament. */
export const BIBLE_BOOKS = [
  'GEN', 'EXO', 'LEV', 'NUM', 'DEU', 'JOS', 'JDG', 'RUT', '1SA', '2SA', '1KI', '2KI', '1CH', '2CH', 'EZR', 'NEH',
  'EST', 'JOB', 'PSA', 'PRO', 'ECC', 'SNG', 'ISA', 'JER', 'LAM', 'EZK', 'DAN', 'HOS', 'JOL', 'AMO', 'OBA', 'JON',
  'MIC', 'NAM', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL',
  'MAT', 'MRK', 'LUK', 'JHN', 'ACT', 'ROM', '1CO', '2CO', 'GAL', 'EPH', 'PHP', 'COL', '1TH', '2TH', '1TI', '2TI',
  'TIT', 'PHM', 'HEB', 'JAS', '1PE', '2PE', '1JN', '2JN', '3JN', 'JUD', 'REV',
] as const

/**
 * The deuterocanonical books (DECISIONS #186): Old Testament in Catholic and Orthodox Bibles, apocrypha in Protestant ones.
 * They stand beside the 66, never among them: the whole Bible, its share and its plan of readings stay as they were.
 * `ESG` and `DAG` hold only the Greek additions to Esther and Daniel.
 */
export const DEUTEROCANON_BOOKS = ['TOB', 'JDT', 'ESG', 'WIS', 'SIR', 'BAR', 'DAG', '1MA', '2MA'] as const

/** Every book that can be read. */
export const ALL_BOOKS = [...BIBLE_BOOKS, ...DEUTEROCANON_BOOKS] as const

export type BookCode = (typeof ALL_BOOKS)[number]

export const OLD_TESTAMENT_BOOKS = 39

export type Testament = 'ot' | 'nt'

export function testamentOf(book: BookCode): Testament {
  return isDeuterocanonical(book) || ALL_BOOKS.indexOf(book) < OLD_TESTAMENT_BOOKS ? 'ot' : 'nt'
}

export function isBookCode(value: string): value is BookCode {
  return (ALL_BOOKS as readonly string[]).includes(value)
}

export function isDeuterocanonical(book: string): boolean {
  return (DEUTEROCANON_BOOKS as readonly string[]).includes(book)
}

/** Holds only the parts of a book that the Hebrew text lacks, so its chapters are not whole. */
export function isAdditions(book: string): boolean {
  return book === 'ESG' || book === 'DAG'
}

/** Chapters of each book (KJV numbering, 1 189 in the 66 books): a book's size decides its achievement's tier (DECISIONS #165). */
export const BOOK_CHAPTERS: Readonly<Record<BookCode, number>> = {
  GEN: 50, EXO: 40, LEV: 27, NUM: 36, DEU: 34, JOS: 24, JDG: 21, RUT: 4, '1SA': 31, '2SA': 24, '1KI': 22, '2KI': 25,
  '1CH': 29, '2CH': 36, EZR: 10, NEH: 13, EST: 10, JOB: 42, PSA: 150, PRO: 31, ECC: 12, SNG: 8, ISA: 66, JER: 52,
  LAM: 5, EZK: 48, DAN: 12, HOS: 14, JOL: 3, AMO: 9, OBA: 1, JON: 4, MIC: 7, NAM: 3, HAB: 3, ZEP: 3, HAG: 2, ZEC: 14,
  MAL: 4,
  MAT: 28, MRK: 16, LUK: 24, JHN: 21, ACT: 28, ROM: 16, '1CO': 16, '2CO': 13, GAL: 6, EPH: 6, PHP: 4, COL: 4,
  '1TH': 5, '2TH': 3, '1TI': 6, '2TI': 4, TIT: 3, PHM: 1, HEB: 13, JAS: 5, '1PE': 5, '2PE': 3, '1JN': 5, '2JN': 1,
  '3JN': 1, JUD: 1, REV: 22,
  TOB: 14, JDT: 16, ESG: 7, WIS: 19, SIR: 51, BAR: 6, DAG: 3, '1MA': 16, '2MA': 15,
}

/**
 * The traditional divisions of the canon, in order, then the deuterocanonical books; every book in exactly one. The
 * Bible shelf of the achievements groups its books by them, and each division of more than one book has its own
 * achievement (DECISIONS #165).
 */
export const BIBLE_SECTIONS = [
  { id: 'law', books: ['GEN', 'EXO', 'LEV', 'NUM', 'DEU'] },
  { id: 'history', books: ['JOS', 'JDG', 'RUT', '1SA', '2SA', '1KI', '2KI', '1CH', '2CH', 'EZR', 'NEH', 'EST'] },
  { id: 'wisdom', books: ['JOB', 'PSA', 'PRO', 'ECC', 'SNG'] },
  { id: 'majorProphets', books: ['ISA', 'JER', 'LAM', 'EZK', 'DAN'] },
  { id: 'minorProphets', books: ['HOS', 'JOL', 'AMO', 'OBA', 'JON', 'MIC', 'NAM', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL'] },
  { id: 'gospels', books: ['MAT', 'MRK', 'LUK', 'JHN'] },
  { id: 'acts', books: ['ACT'] },
  { id: 'paul', books: ['ROM', '1CO', '2CO', 'GAL', 'EPH', 'PHP', 'COL', '1TH', '2TH', '1TI', '2TI', 'TIT', 'PHM'] },
  { id: 'general', books: ['HEB', 'JAS', '1PE', '2PE', '1JN', '2JN', '3JN', 'JUD'] },
  { id: 'prophecy', books: ['REV'] },
  { id: 'deuterocanon', books: DEUTEROCANON_BOOKS },
] as const satisfies ReadonlyArray<{ id: string; books: readonly BookCode[] }>

export type BibleSectionId = (typeof BIBLE_SECTIONS)[number]['id']

/** The divisions of more than one book: each is an achievement of its own. */
export const BIBLE_GROUPS = ['law', 'history', 'wisdom', 'majorProphets', 'minorProphets', 'gospels', 'paul', 'general', 'deuterocanon'] as const satisfies readonly BibleSectionId[]
export type BibleGroupId = (typeof BIBLE_GROUPS)[number]

/** The division a book belongs to. */
export function sectionOf(book: BookCode): (typeof BIBLE_SECTIONS)[number] {
  return BIBLE_SECTIONS.find((section) => (section.books as readonly string[]).includes(book))!
}
