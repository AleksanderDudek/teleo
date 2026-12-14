// Scripture references and quotations in the course (DECISIONS #164). Kept import-free: the generator
// script `scripts/build-course-scripture.mts` runs it directly under Node.

/** Polish book abbreviations (the course's style) → USFM code. */
export const PL_BOOKS: Readonly<Record<string, string>> = {
  Rdz: 'GEN', Wj: 'EXO', Kpł: 'LEV', Lb: 'NUM', Pwt: 'DEU', Joz: 'JOS', Sdz: 'JDG', Rt: 'RUT', '1 Sm': '1SA',
  '2 Sm': '2SA', '1 Krl': '1KI', '2 Krl': '2KI', '1 Krn': '1CH', '2 Krn': '2CH', Ezd: 'EZR', Ne: 'NEH', Est: 'EST',
  Hi: 'JOB', Ps: 'PSA', Prz: 'PRO', Koh: 'ECC', Pnp: 'SNG', Iz: 'ISA', Jr: 'JER', Lm: 'LAM', Ez: 'EZK', Dn: 'DAN',
  Oz: 'HOS', Jl: 'JOL', Am: 'AMO', Ab: 'OBA', Jon: 'JON', Mi: 'MIC', Na: 'NAM', Ha: 'HAB', So: 'ZEP', Ag: 'HAG',
  Za: 'ZEC', Ml: 'MAL', Mt: 'MAT', Mk: 'MRK', Łk: 'LUK', J: 'JHN', Dz: 'ACT', Rz: 'ROM', '1 Kor': '1CO',
  '2 Kor': '2CO', Ga: 'GAL', Ef: 'EPH', Flp: 'PHP', Kol: 'COL', '1 Tes': '1TH', '2 Tes': '2TH', '1 Tm': '1TI',
  '2 Tm': '2TI', Tt: 'TIT', Flm: 'PHM', Hbr: 'HEB', Jk: 'JAS', '1 P': '1PE', '2 P': '2PE', '1 J': '1JN', '2 J': '2JN',
  '3 J': '3JN', Jud: 'JUD', Ap: 'REV',
}

/** English book names → USFM code. */
export const EN_BOOKS: Readonly<Record<string, string>> = {
  Genesis: 'GEN', Exodus: 'EXO', Leviticus: 'LEV', Numbers: 'NUM', Deuteronomy: 'DEU', Joshua: 'JOS', Judges: 'JDG',
  Ruth: 'RUT', '1 Samuel': '1SA', '2 Samuel': '2SA', '1 Kings': '1KI', '2 Kings': '2KI', '1 Chronicles': '1CH',
  '2 Chronicles': '2CH', Ezra: 'EZR', Nehemiah: 'NEH', Esther: 'EST', Job: 'JOB', Psalm: 'PSA', Psalms: 'PSA',
  Proverbs: 'PRO', Ecclesiastes: 'ECC', 'Song of Songs': 'SNG', Isaiah: 'ISA', Jeremiah: 'JER', Lamentations: 'LAM',
  Ezekiel: 'EZK', Daniel: 'DAN', Hosea: 'HOS', Joel: 'JOL', Amos: 'AMO', Obadiah: 'OBA', Jonah: 'JON', Micah: 'MIC',
  Nahum: 'NAM', Habakkuk: 'HAB', Zephaniah: 'ZEP', Haggai: 'HAG', Zechariah: 'ZEC', Malachi: 'MAL', Matthew: 'MAT',
  Mark: 'MRK', Luke: 'LUK', John: 'JHN', Acts: 'ACT', Romans: 'ROM', '1 Corinthians': '1CO', '2 Corinthians': '2CO',
  Galatians: 'GAL', Ephesians: 'EPH', Philippians: 'PHP', Colossians: 'COL', '1 Thessalonians': '1TH',
  '2 Thessalonians': '2TH', '1 Timothy': '1TI', '2 Timothy': '2TI', Titus: 'TIT', Philemon: 'PHM', Hebrews: 'HEB',
  James: 'JAS', '1 Peter': '1PE', '2 Peter': '2PE', '1 John': '1JN', '2 John': '2JN', '3 John': '3JN', Jude: 'JUD',
  Revelation: 'REV',
}

export type ScriptureLang = 'pl' | 'en'

/** One passage: a book, a chapter and the verses quoted or cited from it. */
export interface ScripturePassage {
  book: string
  chapter: number
  verses: number[]
}

const STYLE = {
  // Polish: "Rz 8,15", "1 Kor 14,2.14-15", continued as "Rz 8,1; 12,2".
  pl: { books: PL_BOOKS, sep: ',', list: String.raw`\.` },
  // English: "Romans 8:15", "1 Corinthians 14:2, 14-15", continued as "Psalm 63:3; 145:4".
  en: { books: EN_BOOKS, sep: ':', list: String.raw`, ?` },
} as const

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function patterns(lang: ScriptureLang) {
  const { books, sep, list } = STYLE[lang]
  const names = Object.keys(books).sort((a, b) => b.length - a.length).map(escape).join('|')
  // A verse list item is a verse or a range; an English item must not be the start of "chapter:verse".
  const item = String.raw`\d+(?:[-–]\d+)?` + (lang === 'en' ? String.raw`(?!\d*:\d)` : '')
  const verses = `${item}(?:${list}${item})*`
  const passage = String.raw`(\d+)${sep}(${verses})`
  return {
    whole: new RegExp(String.raw`^(${names}) ${passage}$`, 'u'),
    // In running text: a book, its first passage, and passages of the same book after "; ".
    inText: new RegExp(String.raw`(?<![\p{L}\d])(${names}) ${passage}((?:; \d+${sep}${verses})*)`, 'gu'),
    more: new RegExp(String.raw`; ${passage}`, 'gu'),
  }
}

const PATTERNS = { pl: patterns('pl'), en: patterns('en') }

function verseList(text: string): number[] {
  const out: number[] = []
  for (const item of text.split(/[.,]\s?/)) {
    const [from, to] = item.split(/[-–]/).map(Number)
    if (from === undefined || Number.isNaN(from)) continue
    for (let verse = from; verse <= (to ?? from); verse += 1) out.push(verse)
  }
  return out
}

/** A verse block's reference ("Rz 8,15" / "Romans 8:15"), or null when it is not one passage. */
export function parseReference(ref: string, lang: ScriptureLang): ScripturePassage | null {
  const match = ref.trim().match(PATTERNS[lang].whole)
  if (!match) return null
  const [, name = '', chapter = '', verses = ''] = match
  const book = STYLE[lang].books[name]
  return book ? { book, chapter: Number(chapter), verses: verseList(verses) } : null
}

/** Every passage cited in running text, in order ("(Rz 3,23; 6,23)" gives two). */
export function referencesIn(text: string, lang: ScriptureLang): ScripturePassage[] {
  const out: ScripturePassage[] = []
  for (const match of text.matchAll(PATTERNS[lang].inText)) {
    const [, name = '', chapter = '', verses = '', rest = ''] = match
    const book = STYLE[lang].books[name]
    if (!book) continue
    out.push({ book, chapter: Number(chapter), verses: verseList(verses) })
    for (const more of rest.matchAll(PATTERNS[lang].more)) {
      out.push({ book, chapter: Number(more[1]), verses: verseList(more[2] ?? '') })
    }
  }
  return out
}

/** The key of one verse in the scripture file: "ROM 8:15". */
export function verseKey(book: string, chapter: number, verse: number): string {
  return `${book} ${chapter}:${verse}`
}

export function passageKeys(passage: ScripturePassage): string[] {
  return passage.verses.map((verse) => verseKey(passage.book, passage.chapter, verse))
}

/** Case, punctuation and quotation marks do not count when a quotation is compared with its source. */
export function normalizeScripture(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/(?<!\p{L})'|'(?!\p{L})/gu, ' ')
    .replace(/[^\p{L}\p{N}' ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * The parts of a quotation that are not in its source. A quotation may leave words out only where it says so
 * with "…"; every part between the ellipses must appear in the source word for word, in order.
 */
export function unquotedParts(quote: string, source: string): string[] {
  const text = ` ${normalizeScripture(source)} `
  let from = 0
  const missing: string[] = []
  for (const part of quote.split(/…|\.\.\./)) {
    const words = normalizeScripture(part)
    if (!words) continue
    const at = text.indexOf(` ${words} `, from)
    if (at < 0) missing.push(part.trim())
    else from = at + words.length + 1
  }
  return missing
}
