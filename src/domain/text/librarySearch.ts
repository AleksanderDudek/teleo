import { searchKey } from '@/lib/search'

/*
 * Library search (DECISIONS #130, #145): every word of the query must start a word of the text, in any order; a match
 * in the title counts most, then in what the text is prayed for (need and area labels), its tags, its words and the
 * note read before it. Long words are also tried one or two letters shorter, so one Polish form finds another
 * ("długi" finds "długów"), and a word of five letters or more that starts nothing may match a word of the title,
 * needs or tags with one typo (two from nine letters), at a third of the weight. Digits count (*Psalm 91*). Pure module.
 */

/** What a text is searched by; `labels` are the names of its needs and their areas in the interface language. */
export interface SearchFields {
  title: string
  labels: readonly string[]
  tags: readonly string[]
  body: string
  /** Read before praying (DECISIONS #132): verse references, where it stands in its set. */
  note?: string
}

/** Each field folded once into ` word word … ` (a space on both sides), so "starts a word" is one `includes`. */
export interface SearchIndex {
  title: string
  labels: string
  tags: string
  body: string
  note: string
}

const WEIGHTS = { title: 8, labels: 4, tags: 2, body: 1, note: 0.5 } as const
/** The fields a typo is forgiven in: what a person names a prayer by, not every word of it (also: a cheap pass). */
const FUZZY_FIELDS = ['title', 'labels', 'tags'] as const
const FUZZY_FACTOR = 1 / 3
const FUZZY_MIN_LENGTH = 5
/** From this length a word may hold two typos. */
const FUZZY_TWO_LENGTH = 9
/** A word reached only through its shortened form counts a little less than one that starts as typed. */
const STEM_FACTOR = 0.5
/** Saying a word more often lifts a text a little — never above a match in a tag. */
const REPEAT_BONUS = 0.25
const MAX_REPEATS = 3

const words = (value: string) => ` ${searchKey(value).split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(' ')} `

export const indexForSearch = (fields: SearchFields): SearchIndex => ({
  title: words(fields.title),
  labels: words(fields.labels.join(' ')),
  tags: words(fields.tags.join(' ')),
  body: words(fields.body),
  note: words(fields.note ?? ''),
})

/** The words of a query, folded and once each. */
export const searchTerms = (query: string): string[] => [...new Set(words(query).trim().split(' ').filter(Boolean))]

/** A term as typed, then one letter shorter from five letters and two shorter from seven — never under four. */
function stems(term: string): string[] {
  const out = [term]
  if (term.length >= 5) out.push(term.slice(0, -1))
  if (term.length >= 7) out.push(term.slice(0, -2))
  return out
}

function occurrences(field: string, prefix: string): number {
  let count = 0
  for (let at = field.indexOf(prefix); at !== -1 && count <= MAX_REPEATS; at = field.indexOf(prefix, at + 1)) count++
  return count
}

function fieldScore(field: string, term: string): number {
  for (const [rank, stem] of stems(term).entries()) {
    const count = occurrences(field, ` ${stem}`)
    if (count > 0) return (rank === 0 ? 1 : STEM_FACTOR) * (1 + REPEAT_BONUS * (Math.min(count, MAX_REPEATS) - 1))
  }
  return 0
}

/** Optimal string alignment distance (a swap of two neighbours is one edit), or `cap + 1` once it must exceed `cap`. */
function typoDistance(a: string, b: string, cap: number): number {
  if (Math.abs(a.length - b.length) > cap) return cap + 1
  let before: number[] = []
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    let rowMin = i
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1]
      let value = Math.min((previous[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, (previous[j - 1] ?? 0) + (same ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) value = Math.min(value, (before[j - 2] ?? 0) + 1)
      row.push(value)
      rowMin = Math.min(rowMin, value)
    }
    if (rowMin > cap) return cap + 1
    before = previous
    previous = row
  }
  return previous[b.length] ?? 0
}

/** The words of each searched field, split once per index (only a query with a typo needs them). */
const fieldWords = new WeakMap<SearchIndex, Map<keyof SearchIndex, string[]>>()

function wordsOf(index: SearchIndex, field: keyof SearchIndex): string[] {
  let fields = fieldWords.get(index)
  if (!fields) fieldWords.set(index, (fields = new Map()))
  let list = fields.get(field)
  if (!list) fields.set(field, (list = [...new Set(index[field].trim().split(' ').filter(Boolean))]))
  return list
}

/** Whether a word of the field is the term with a typo — or starts with it, the term being typed. */
function fuzzyHit(index: SearchIndex, field: keyof SearchIndex, term: string): boolean {
  const cap = term.length >= FUZZY_TWO_LENGTH ? 2 : 1
  return wordsOf(index, field).some(
    (word) =>
      word.length >= FUZZY_MIN_LENGTH - 1 &&
      (typoDistance(term, word, cap) <= cap || (word.length > term.length && typoDistance(term, word.slice(0, term.length), cap) <= cap)),
  )
}

function termScore(index: SearchIndex, term: string): number {
  let score = 0
  for (const field of Object.keys(WEIGHTS) as (keyof SearchIndex)[]) {
    // Only the words count repeats: a title or a tag says a word once however it is written.
    const value = fieldScore(index[field], term)
    score += WEIGHTS[field] * (field === 'body' ? value : Math.min(value, 1))
  }
  if (score > 0 || term.length < FUZZY_MIN_LENGTH) return score
  for (const field of FUZZY_FIELDS) if (fuzzyHit(index, field, term)) score += WEIGHTS[field] * FUZZY_FACTOR
  return score
}

/** How well a text answers the query: 0 when a word is missing anywhere, higher for better places; 1 for no query. */
export function searchScore(index: SearchIndex, terms: readonly string[]): number {
  let total = 0
  for (const term of terms) {
    const score = termScore(index, term)
    if (score === 0) return 0
    total += score
  }
  return terms.length === 0 ? 1 : total
}

/** The items that answer the query, best first; equals keep the order they came in (the caller's own sort). */
export function rankBySearch<T>(items: readonly T[], terms: readonly string[], indexOf: (item: T) => SearchIndex | undefined): T[] {
  if (terms.length === 0) return [...items]
  return items
    .map((item, order) => ({ item, order, score: searchScore(indexOf(item) ?? indexForSearch(EMPTY), terms) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map((entry) => entry.item)
}

const EMPTY: SearchFields = { title: '', labels: [], tags: [], body: '' }
