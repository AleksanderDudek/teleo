import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/schema'
import type { IntentionPhotoRow, IntentionRow } from '@/db/types'
import { photosOf } from '@/services/intentions'

/** The dream gallery (DECISIONS #189): rows only — the photographs are read where one intention is shown. */
export const useIntentions = (): IntentionRow[] | undefined => useLiveQuery(() => db.intentions.toArray(), [])

/** One intention with its photographs; `null` when there is none (or no id). */
export const useIntention = (id: string | undefined): { intention: IntentionRow; photos: IntentionPhotoRow[] } | null | undefined =>
  useLiveQuery(async () => {
    if (!id) return null
    const intention = await db.intentions.get(id)
    return intention ? { intention, photos: await photosOf(id) } : null
  }, [id])
