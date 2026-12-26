import type { GrammaticalForm, Lang } from '@/domain/types'

/** A sentence of a day, in the speaker's grammatical form where the forms differ; `[… prompt]` is a moment for own words. */
export type NovenaSentence = string | Record<GrammaticalForm, string>

export interface NovenaText {
  /** What this day is about, when the novena names it. */
  theme?: string
  sentences: NovenaSentence[]
}

/** `public/novenas/<lang>/<id>.json`. */
export interface NovenaFile {
  id: string
  lang: Lang
  title: string
  /** How many days when every day has the same words; otherwise which of `texts` each day has. */
  days: number | number[]
  texts: NovenaText[]
}

/** When a novena traditionally begins: a date (`MM-DD`), or days from Easter or from the first Sunday of Advent. */
export type NovenaStart = string | ['easter' | 'advent', number]

/** A row of the index, `src/content/novenas/<lang>.json`. */
export interface NovenaEntry {
  /** The same in both languages: progress is kept under it. */
  id: string
  title: string
  days: number
  /** Words of one day, on average. */
  words: number
  start?: NovenaStart
  /** The feast it leads to (`MM-DD`). */
  feast?: string
  /** What it is prayed for, in words. */
  patron?: string
}
