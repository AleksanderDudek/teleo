import type { GrammaticalForm, Lang, SplitMode, TextSet, TextType } from '@/domain/types'
import sessionsJson from './sessions.json'
import textsJson from './texts.json'

/** Builtin text definition. PL texts may carry m/f/n variants (spec §7.4, DECISIONS #26). */
export interface BuiltinTextDef {
  key: string
  lang: Lang
  type: TextType
  title: string
  splitMode: SplitMode
  tags: string[]
  /** What it is prayed for: ids of `src/domain/text/needs.ts`, main need first (DECISIONS #125). */
  needs: string[]
  segments?: string[]
  variants?: Record<GrammaticalForm, string[]>
  /** Shown on the text page before the text, never spoken (DECISIONS #132). */
  note?: string
  /** A part of a prayer split for its size (DECISIONS #144). */
  set?: TextSet
}

export interface BuiltinSessionDef {
  key: string
  lang: Lang
  name: string
  /** Which onboarding focus this session belongs to. */
  focus: 'prayers' | 'affirmations'
  items: { text: string; repeat: number }[]
}

// JSON imports widen literal types to `string`; `content.test.ts` validates the data.
/** The core builtin texts, bundled: the classic prayers, Scripture and affirmations the sessions use. */
export const CORE_TEXTS = textsJson as BuiltinTextDef[]
export const BUILTIN_SESSIONS = sessionsJson as BuiltinSessionDef[]

/** A sentence of the prayer library: one string, or m/f/n forms where it shows the speaker's gender. */
export type LibrarySentence = string | Record<GrammaticalForm, string>

/** How the prayer library is stored: gendered sentences inline, not three full lists (half the download). */
export interface LibraryTextDef extends Omit<BuiltinTextDef, 'segments' | 'variants'> {
  segments: LibrarySentence[]
  /** Says all the sentences this many times over (the Jesus Prayer in counts, DECISIONS #183); once when absent. */
  repeat?: number
}

/** A library text as a builtin definition: `variants` as soon as one sentence has m/f/n forms. */
export function expandLibraryText({ segments: once, repeat = 1, ...def }: LibraryTextDef): BuiltinTextDef {
  const segments = Array.from({ length: repeat }, () => once).flat()
  if (segments.every((segment) => typeof segment === 'string')) return { ...def, segments }
  const form = (f: GrammaticalForm) => segments.map((segment) => (typeof segment === 'string' ? segment : segment[f]))
  return { ...def, variants: { m: form('m'), f: form('f'), n: form('n') } }
}

/**
 * The prayer library (`prayers/*.json`, and the Orthodox prayer book in `prayers/orthodox/*.json`): separate chunks
 * loaded only when builtins are seeded or re-rendered, never at start-up (DECISIONS #126, #138).
 */
export async function loadLibraryTexts(): Promise<BuiltinTextDef[]> {
  const [en, pl, orthodoxEn, orthodoxPl] = await Promise.all([
    import('./prayers/en.json'),
    import('./prayers/pl.json'),
    import('./prayers/orthodox/en.json'),
    import('./prayers/orthodox/pl.json'),
  ])
  return ([...en.default, ...pl.default, ...orthodoxEn.default, ...orthodoxPl.default] as LibraryTextDef[]).map(expandLibraryText)
}

/** Every builtin text: the core set, then the prayer library. */
export async function loadBuiltinTexts(): Promise<BuiltinTextDef[]> {
  return [...CORE_TEXTS, ...(await loadLibraryTexts())]
}

export const builtinTextId = (key: string) => `builtin:${key}`
export const builtinSessionId = (key: string) => `builtin:${key}`

/** Segments of a builtin text for the chosen grammatical form (non-variant texts ignore it). */
export function builtinSegments(def: BuiltinTextDef, form: GrammaticalForm): string[] {
  if (def.variants) return def.variants[form]
  return def.segments ?? []
}

/** Body text reconstructed from segments: sentences flow as prose, line-mode texts keep lines. */
export function joinSegments(segments: readonly string[], mode: SplitMode): string {
  return segments.join(mode === 'line' ? '\n' : ' ')
}
