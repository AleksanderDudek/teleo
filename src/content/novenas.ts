import type { NovenaEntry } from '@/domain/novena/types'
import type { Lang } from '@/domain/types'

/** The list of novenas (DECISIONS #182): one lazy chunk per language; the words themselves are files in `public/novenas/`. */
export async function loadNovenaIndex(lang: Lang): Promise<NovenaEntry[]> {
  // JSON imports widen literal types; `novenas.test.ts` validates the data.
  const chunk = lang === 'pl' ? await import('./novenas/pl.json') : await import('./novenas/en.json')
  return chunk.default as unknown as NovenaEntry[]
}
