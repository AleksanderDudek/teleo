// Builds src/content/course/scripture.json: the text of every verse the course quotes or cites, from the
// translations it quotes (DECISIONS #164) — Polish: Uwspółcześniona Biblia Gdańska (UBG 2017, free for
// non-commercial use, scrollmapper/bible_databases), English: World English Bible (2020 stable text, public domain,
// eBible.org). The course test checks every quotation against this file and every reference against its verses.
// Run: `npm run course:scripture` after changing a reference (outputs are committed). Sources are cached in
// node_modules/.cache/teleo-bible; the WEB archive is unpacked with the system `unzip`.
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { BIBLE_BOOKS } from '../src/domain/bible/books.ts'
import { parseReference, passageKeys, referencesIn, type ScriptureLang, type ScripturePassage } from '../src/domain/course/scripture.ts'

const CACHE = new URL('../node_modules/.cache/teleo-bible/', import.meta.url)
const CONTENT = new URL('../src/content/course/', import.meta.url)
const UBG = 'https://raw.githubusercontent.com/scrollmapper/bible_databases/master/formats/json/PolUGdanska.json'
const WEB = 'https://ebible.org/Scriptures/engwebp_vpl.zip'

const SOURCES = {
  pl: 'Uwspółcześniona Biblia Gdańska (UBG) © 2017 Fundacja Wrota Nadziei',
  en: 'World English Bible (WEB), 2020 stable text, public domain',
} as const

async function cached(url: string): Promise<URL> {
  const file = new URL(url.slice(url.lastIndexOf('/') + 1), CACHE)
  try {
    await readFile(file)
  } catch {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
    await mkdir(CACHE, { recursive: true })
    await writeFile(file, Buffer.from(await response.arrayBuffer()))
  }
  return file
}

const clean = (text: string) => text.replaceAll('¶', '').replace(/\s+/g, ' ').trim()

async function ubg(): Promise<Map<string, string>> {
  interface SourceFile {
    books: Array<{ chapters: Array<{ chapter: number; verses: Array<{ verse: number; text: string }> }> }>
  }
  const data = JSON.parse(await readFile(await cached(UBG), 'utf8')) as SourceFile
  if (data.books.length !== BIBLE_BOOKS.length) throw new Error(`UBG: ${data.books.length} books`)
  const verses = new Map<string, string>()
  data.books.forEach((book, index) => {
    for (const chapter of book.chapters) {
      for (const verse of chapter.verses) verses.set(`${BIBLE_BOOKS[index]} ${chapter.chapter}:${verse.verse}`, clean(verse.text))
    }
  })
  return verses
}

async function web(): Promise<Map<string, string>> {
  const archive = fileURLToPath(await cached(WEB))
  const text = execFileSync('unzip', ['-p', archive, 'engwebp_vpl.txt'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  // The file names books with its own codes ("JOH", "PHI"), in canonical order.
  const codes = new Map<string, string>()
  const verses = new Map<string, string>()
  for (const line of text.split('\n')) {
    const match = line.match(/^(\S+) (\d+):(\d+) (.*)$/)
    if (!match) continue
    const [, code = '', chapter, verse, words = ''] = match
    if (!codes.has(code)) codes.set(code, BIBLE_BOOKS[codes.size] ?? '?')
    verses.set(`${codes.get(code)} ${chapter}:${verse}`, clean(words))
  }
  if (codes.size !== BIBLE_BOOKS.length) throw new Error(`WEB: ${codes.size} books`)
  return verses
}

interface Block {
  verse?: string
  ref?: string
}

function passagesOf(lang: ScriptureLang, lessons: Array<{ id: string; reading: Array<string | Block>; task: string; today: string }>): ScripturePassage[] {
  const out: ScripturePassage[] = []
  for (const lesson of lessons) {
    for (const block of lesson.reading) {
      if (typeof block === 'object' && block.verse !== undefined) {
        const passage = parseReference(block.ref ?? '', lang)
        if (!passage) throw new Error(`${lang}.${lesson.id}: cannot read the reference "${block.ref}"`)
        out.push(passage)
      } else {
        out.push(...referencesIn(JSON.stringify(block), lang))
      }
    }
    out.push(...referencesIn(`${lesson.task}\n${lesson.today}`, lang))
  }
  return out
}

const BIBLES = { pl: await ubg(), en: await web() }
const result: Record<string, { source: string; verses: Record<string, string> }> = {}
for (const lang of ['pl', 'en'] as const) {
  const course = JSON.parse(await readFile(new URL(`${lang}.json`, CONTENT), 'utf8'))
  const keys = new Set(passagesOf(lang, course.lessons).flatMap(passageKeys))
  // WEB keeps a few verse numbers empty (Acts 8:37): those are not in its text either.
  const missing = [...keys].filter((key) => !BIBLES[lang].get(key))
  if (missing.length) throw new Error(`${lang}: no such verse: ${missing.join(', ')}`)
  const order = (key: string) => {
    const [book = '', place = ''] = key.split(' ')
    const [chapter = 0, verse = 0] = place.split(':').map(Number)
    return BIBLE_BOOKS.indexOf(book as (typeof BIBLE_BOOKS)[number]) * 1e6 + chapter * 1e3 + verse
  }
  const sorted = [...keys].sort((a, b) => order(a) - order(b))
  result[lang] = { source: SOURCES[lang], verses: Object.fromEntries(sorted.map((key) => [key, BIBLES[lang].get(key)!])) }
  console.log(`${lang}: ${sorted.length} verses`)
}
await writeFile(new URL('scripture.json', CONTENT), `${JSON.stringify(result, null, 2)}\n`)
