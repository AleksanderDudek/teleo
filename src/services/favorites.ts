import { db } from '@/db/schema'
import type { SavedSentenceRow } from '@/db/types'
import { savedFor } from '@/domain/favorites/sentences'
import type { Lang } from '@/domain/types'
import { newId } from '@/lib/id'

/*
 * Favourite texts and saved sentences (DECISIONS #154). Each in its own table, one transaction per tap: a re-seed of
 * the library rewrites the builtin text rows and may replace their sentence rows, and neither must take a star away.
 */

/** Stars `textId` or takes its star away; returns whether it is a favourite now. */
export async function toggleFavorite(textId: string, now = Date.now()): Promise<boolean> {
  return db.transaction('rw', [db.texts, db.favorites], async () => {
    if (!(await db.texts.get(textId))) throw new Error(`no text ${textId}`)
    if (await db.favorites.get(textId)) {
      await db.favorites.delete(textId)
      return false
    }
    await db.favorites.put({ textId, createdAt: now })
    return true
  })
}

/** Saves a sentence of a text with its words, or takes it away when it is saved; returns whether it is saved now. */
export async function toggleSavedSentence(textId: string, segmentId: string, now = Date.now()): Promise<boolean> {
  return db.transaction('rw', [db.texts, db.segments, db.savedSentences], async () => {
    const [text, segment] = await Promise.all([db.texts.get(textId), db.segments.get(segmentId)])
    if (!text || !segment || segment.textId !== textId) throw new Error(`no sentence ${segmentId} in ${textId}`)
    const existing = savedFor(await db.savedSentences.where('textId').equals(textId).toArray(), textId, segment)
    if (existing) {
      await db.savedSentences.delete(existing.id)
      return false
    }
    await db.savedSentences.add({
      id: newId(),
      textId,
      segmentId,
      order: segment.order,
      content: segment.content,
      lang: text.lang,
      type: text.type,
      title: text.title,
      createdAt: now,
    })
    return true
  })
}

/** The saved sentences of one language (one language at a time), newest first. */
export async function savedSentences(lang: Lang): Promise<SavedSentenceRow[]> {
  const rows = await db.savedSentences.where('lang').equals(lang).toArray()
  return rows.sort((a, b) => b.createdAt - a.createdAt)
}

export const forgetSavedSentence = (id: string) => db.savedSentences.delete(id)

/** Puts a sentence taken away back as it was (the undo of {@link forgetSavedSentence}). */
export const keepSavedSentence = (row: SavedSentenceRow) => db.savedSentences.put(row)
