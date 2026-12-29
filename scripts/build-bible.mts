// Builds public/bible/<translation>/{index,<BOOK>}.json from public-domain Bible texts.
// Run: `npm run bible` (outputs are committed). Sources: scrollmapper/bible_databases (JSON), cached in
// node_modules/.cache/teleo-bible. The reading plan comes from src/domain/bible/readings.ts — the same
// tested function the app documents — so reading ids are stable data, not recomputed at runtime.
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { BIBLE_BOOKS, DEUTEROCANON_BOOKS } from '../src/domain/bible/books.ts'
import { countWords, planReadings, type Verse } from '../src/domain/bible/readings.ts'
import { WORDS_PER_MINUTE } from '../src/domain/reading/pace.ts'
import { WUJEK_CORRECTIONS } from './deuterocanon-corrections.mts'

const SOURCE = 'https://raw.githubusercontent.com/scrollmapper/bible_databases/master/formats/json/'
const CACHE = new URL('../node_modules/.cache/teleo-bible/', import.meta.url)
const OUT = new URL('../public/bible/', import.meta.url)

interface SourceFile {
  books: Array<{ name: string; chapters: Array<{ chapter: number; verses: Array<{ verse: number; text: string }> }> }>
}

const TRANSLATIONS = {
  kjv: {
    lang: 'en',
    file: 'KJVPCE.json',
    // The PCE file has a few empty verses; the same (public-domain) words are taken from the 1769 KJV file.
    backfill: 'KJV.json',
    name: 'King James Version (Pure Cambridge Edition)',
  },
  pbg: { lang: 'pl', file: 'PolGdanska.json', backfill: undefined, name: 'Biblia Gdańska (1881)' },
} as const

async function source(file: string): Promise<SourceFile> {
  const cached = new URL(file, CACHE)
  try {
    return JSON.parse(await readFile(cached, 'utf8')) as SourceFile
  } catch {
    const response = await fetch(`${SOURCE}${file}`)
    if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`)
    const text = await response.text()
    await mkdir(CACHE, { recursive: true })
    await writeFile(cached, text)
    return JSON.parse(text) as SourceFile
  }
}

/** Pilcrows, the odd editorial bracket and the printer's closing "THE END." are not spoken; whitespace is normalised. */
function clean(text: string): string {
  return text.replaceAll('¶', '').replace(/\s*THE END\.\s*$/, '').replace(/[[\]]/g, '').replace(/\s+/g, ' ').trim()
}

/** Divine names that are printed in capitals throughout, not only at a chapter start. */
const CAPITAL_NAMES = new Set(['LORD', 'GOD', 'JEHOVAH', 'JAH'])

/** Chapter openings are set in capitals ("IN the beginning", "…of David. HEAR me"); read them as ordinary words. */
function chapterOpening(text: string): string {
  return text.replace(/(?<![\p{L}])\p{Lu}{2,}(?![\p{L}])/gu, (word) => (CAPITAL_NAMES.has(word) ? word : word[0] + word.slice(1).toLowerCase()))
}

// --- The deuterocanonical books (DECISIONS #186) ---------------------------------
// Neither edition above has them. English: the KJV's own Apocrypha (eBible.org). Polish: the Wujek Bible, the old Catholic
// translation, since the Gdańsk edition used here has none of them. Both keep the numbering of the Vulgate for the additions
// to Esther (10:4–16:24) and Daniel (3:24 ff., 13, 14), which hold only what the Hebrew books lack.

const DEUTEROCANON = {
  kjv: { name: 'King James Version, Apocrypha', source: 'https://ebible.org/Scriptures/eng-kjv_usfm.zip', load: kjvApocrypha },
  pbg: { name: 'Biblia Jakuba Wujka (wyd. 1911)', source: 'https://emendatio.reverdin.eu/scarica/pl-wujek-1911.json', load: wujek },
} as const

/** Downloads a file once; returns its path in the cache. */
async function download(url: string): Promise<string> {
  const cached = new URL(url.slice(url.lastIndexOf('/') + 1), CACHE)
  try {
    await readFile(cached)
  } catch {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
    await mkdir(CACHE, { recursive: true })
    await writeFile(cached, new Uint8Array(await response.arrayBuffer()))
  }
  return fileURLToPath(cached)
}

async function kjvApocrypha(url: string): Promise<Map<string, Verse[]>> {
  const archive = await download(url)
  // Verses only: headings and the two prologues of Sirach (unnumbered, and absent from the Polish edition) are left out.
  const book = (file: string, chapterOf = (c: number) => c, verseOf = (v: number) => v): Verse[] => {
    const usfm = execFileSync('unzip', ['-p', archive, `${file}eng-kjv.usfm`], { encoding: 'utf8' })
    const verses: Verse[] = []
    let chapter = 0
    for (const line of usfm.split('\n')) {
      chapter = Number(/^\\c (\d+)/.exec(line)?.[1] ?? chapter)
      const verse = /^\\v (\d+) (.*)$/.exec(line.trim())
      if (verse) verses.push({ c: chapterOf(chapter), v: verseOf(Number(verse[1])), t: clean(verse[2]!.replace(/\\add\*/g, '').replace(/\\add /g, '')) })
    }
    return verses
  }
  return new Map([
    ['TOB', book('41-TOB')],
    ['JDT', book('42-JDT')],
    ['ESG', book('43-ESG')],
    ['WIS', book('45-WIS')],
    ['SIR', book('46-SIR')],
    ['BAR', book('47-BAR')],
    ['DAG', [...book('49-S3Y', () => 3, (v) => v + 23), ...book('50-SUS', () => 13), ...book('51-BEL', () => 14)]],
    ['1MA', book('52-1MA')],
    ['2MA', book('53-2MA')],
  ])
}

async function wujek(url: string): Promise<Map<string, Verse[]>> {
  const { text } = JSON.parse(await readFile(await download(url), 'utf8')) as { text: Record<string, Record<string, Record<string, string>>> }
  for (const [book, place, from, to] of WUJEK_CORRECTIONS) {
    const [chapter = '', verse = ''] = place.split(':')
    const verses = text[book]![chapter]!
    const old = verses[verse]
    if (from === '' ? old !== undefined : old?.split(from).length !== 2) throw new Error(`${book} ${place}: “${from}” does not fit the source`)
    verses[verse] = from === '' ? to : old!.replace(from, to).trim()
  }
  /** Esther and Daniel are whole in this Bible; the rest of them is in the Hebrew books already. */
  const belongs = (book: string, c: number, v: number) =>
    book === 'ESG' ? c > 10 || (c === 10 && v >= 4) : book === 'DAG' ? c > 12 || (c === 3 && v >= 24 && v <= 90) : true
  return new Map(
    DEUTEROCANON_BOOKS.map((book) => [
      book,
      Object.entries(text[book]!)
        .flatMap(([c, verses]) => Object.entries(verses).map(([v, t]): Verse => ({ c: Number(c), v: Number(v), t: clean(t) })))
        .filter(({ c, v }) => belongs(book, c, v))
        .sort((a, b) => a.c - b.c || a.v - b.v),
    ]),
  )
}

async function deuterocanon(code: keyof typeof DEUTEROCANON, wpm: number, dir: URL) {
  const { name, source: url, load } = DEUTEROCANON[code]
  const texts = await load(url)
  const books = []
  for (const book of DEUTEROCANON_BOOKS) {
    const verses = texts.get(book)!.map((verse) => (verse.v === 1 ? { ...verse, t: chapterOpening(verse.t) } : verse))
    const chapters = [...new Set(verses.map((verse) => verse.c))]
    // The additions to Daniel are three separate stories: no reading runs from one into the next.
    const parts = book === 'DAG' ? chapters.map((chapter) => verses.filter((verse) => verse.c === chapter)) : [verses]
    const readings = parts.flatMap((part) => planReadings(part, wpm))
    await writeFile(
      new URL(`${book}.json`, dir),
      JSON.stringify({ t: code, b: book, v: verses.map((verse) => [verse.c, verse.v, verse.t]), r: readings.map((r) => [...r.from, ...r.to, r.words]) }),
    )
    books.push({ b: book, chapters: chapters.length, words: verses.reduce((sum, verse) => sum + countWords(verse.t), 0), readings: readings.length })
  }
  const sum = (key: 'readings' | 'words') => books.reduce((total, book) => total + book[key], 0)
  return { name, license: 'Public domain', source: url, readings: sum('readings'), words: sum('words'), books }
}

for (const [code, spec] of Object.entries(TRANSLATIONS)) {
  const main = await source(spec.file)
  const backfill = spec.backfill ? await source(spec.backfill) : undefined
  if (main.books.length !== BIBLE_BOOKS.length) throw new Error(`${code}: ${main.books.length} books`)
  const wpm = WORDS_PER_MINUTE[spec.lang]
  const dir = new URL(`${code}/`, OUT)
  await mkdir(dir, { recursive: true })
  const books = []
  let skipped = 0
  let filled = 0
  for (const [i, book] of main.books.entries()) {
    const bookCode = BIBLE_BOOKS[i]!
    const verses: Verse[] = []
    for (const chapter of book.chapters) {
      for (const verse of chapter.verses) {
        let text = clean(verse.text)
        if (!text && backfill) {
          const other = backfill.books[i]?.chapters.find((c) => c.chapter === chapter.chapter)?.verses.find((v) => v.verse === verse.verse)
          text = clean(other?.text ?? '')
          if (text) filled++
        }
        // Empty verses are versification gaps (merged into a neighbour in this edition).
        if (!text) {
          skipped++
          continue
        }
        verses.push({ c: chapter.chapter, v: verse.verse, t: verse.verse === 1 ? chapterOpening(text) : text })
      }
    }
    const readings = planReadings(verses, wpm)
    const words = verses.reduce((sum, verse) => sum + countWords(verse.t), 0)
    await writeFile(
      new URL(`${bookCode}.json`, dir),
      JSON.stringify({
        t: code,
        b: bookCode,
        v: verses.map((verse) => [verse.c, verse.v, verse.t]),
        r: readings.map((r) => [...r.from, ...r.to, r.words]),
      }),
    )
    books.push({ b: bookCode, chapters: book.chapters.length, words, readings: readings.length })
  }
  const index = {
    translation: code,
    lang: spec.lang,
    name: spec.name,
    license: 'Public domain',
    source: 'https://github.com/scrollmapper/bible_databases',
    wordsPerMinute: wpm,
    readings: books.reduce((sum, b) => sum + b.readings, 0),
    words: books.reduce((sum, b) => sum + b.words, 0),
    books,
    deuterocanon: await deuterocanon(code as keyof typeof DEUTEROCANON, wpm, dir),
  }
  await writeFile(new URL('index.json', dir), `${JSON.stringify(index, null, 1)}\n`)
  console.log(`${code}: ${index.readings} readings, ${index.words} words, ${skipped} empty verses skipped, ${filled} backfilled; deuterocanon: ${index.deuterocanon.readings} readings, ${index.deuterocanon.words} words`)
}
