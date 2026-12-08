import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/schema'
import type { SavedSentenceRow } from '@/db/types'
import type { Lang } from '@/domain/types'
import { savedSentences } from '@/services/favorites'

/** The ids of the favourite texts, kept live (DECISIONS #154). `undefined` while loading. */
export function useFavoriteIds(): ReadonlySet<string> | undefined {
  return useLiveQuery(async () => new Set((await db.favorites.toArray()).map((row) => row.textId)), [])
}

/** Whether one text is a favourite, kept live. `undefined` while loading. */
export function useIsFavorite(textId: string | undefined): boolean | undefined {
  return useLiveQuery(async () => (textId ? (await db.favorites.get(textId)) !== undefined : false), [textId])
}

/** The saved sentences of one language, newest first, kept live. `undefined` while loading. */
export function useSavedSentences(lang: Lang): SavedSentenceRow[] | undefined {
  return useLiveQuery(() => savedSentences(lang), [lang])
}

/** The sentences saved from one text, kept live. `undefined` while loading. */
export function useSavedOfText(textId: string | undefined): SavedSentenceRow[] | undefined {
  return useLiveQuery(async () => (textId ? db.savedSentences.where('textId').equals(textId).toArray() : []), [textId])
}
