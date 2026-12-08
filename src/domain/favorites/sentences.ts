import { LANGS, TEXT_TYPES, type Lang, type TextType } from '@/domain/types'

/**
 * A sentence kept for itself (DECISIONS #154): starred on its text's page, listed in *Saved sentences*, and the stuff an
 * own prayer can be put together from. Its words are kept as they were when saved — a re-seed of the library (a new
 * content version, another grammatical form) or an edit may replace the sentence row, and a deleted text leaves them.
 */
export interface SavedSentence {
  id: string
  textId: string
  /** The sentence row it was saved from (may be gone since; then it is found by its words, see {@link savedFor}). */
  segmentId: string
  /** Its place in the text when saved: a text's saved sentences are listed in this order. */
  order: number
  content: string
  lang: Lang
  /** The type of its text: a prayer put together from affirmations only is an affirmation. */
  type: TextType
  /** The text's title when saved, shown once the text is gone. */
  title: string
  createdAt: number
}

const words = (text: string) => text.trim().replace(/\s+/g, ' ')

/** The saved row of a sentence of a text: by its id, or — after a re-seed or an edit gave it a new id — by its words. */
export function savedFor(
  saved: readonly SavedSentence[],
  textId: string,
  segment: { id: string; content: string },
): SavedSentence | undefined {
  const ofText = saved.filter((row) => row.textId === textId)
  return ofText.find((row) => row.segmentId === segment.id) ?? ofText.find((row) => words(row.content) === words(segment.content))
}

export interface SentenceGroup {
  textId: string
  title: string
  sentences: SavedSentence[]
}

/**
 * Saved sentences by text: the text saved from most recently first, its sentences in the text's order. A group is named
 * by the text's title now (`titleOf`) when it still has one, else by the title kept when saving.
 */
export function groupByText(saved: readonly SavedSentence[], titleOf: (textId: string) => string | undefined = () => undefined): SentenceGroup[] {
  const groups = new Map<string, SavedSentence[]>()
  for (const row of saved) groups.set(row.textId, [...(groups.get(row.textId) ?? []), row])
  const latest = (rows: readonly SavedSentence[]) => Math.max(...rows.map((row) => row.createdAt))
  return [...groups.entries()]
    .sort(([, a], [, b]) => latest(b) - latest(a))
    .map(([textId, rows]) => ({
      textId,
      title: titleOf(textId) ?? rows.reduce((last, row) => (row.createdAt >= last.createdAt ? row : last)).title,
      sentences: [...rows].sort((a, b) => a.order - b.order || a.createdAt - b.createdAt),
    }))
}

/** What the editor opens with when an own prayer is put together from saved sentences. */
export interface ComposedDraft {
  type: TextType
  lang: Lang
  /** One sentence per line: a saved sentence is neither split at its commas nor joined to the next. */
  splitMode: 'line'
  segments: string[]
}

/** The chosen sentences, in the order chosen, as a new text of the interface language. */
export function composeDraft(chosen: readonly SavedSentence[], lang: Lang): ComposedDraft {
  return {
    type: chosen.length > 0 && chosen.every((row) => row.type === 'affirmation') ? 'affirmation' : 'prayer',
    lang,
    splitMode: 'line',
    segments: chosen.map((row) => words(row.content)),
  }
}

/** Whether router state holds a draft (it comes back through history, so it is checked like any input). */
export function isComposedDraft(value: unknown): value is ComposedDraft {
  if (typeof value !== 'object' || value === null) return false
  const draft = value as Record<string, unknown>
  return (
    (TEXT_TYPES as readonly unknown[]).includes(draft.type) &&
    (LANGS as readonly unknown[]).includes(draft.lang) &&
    draft.splitMode === 'line' &&
    Array.isArray(draft.segments) &&
    draft.segments.length > 0 &&
    draft.segments.every((segment) => typeof segment === 'string')
  )
}

/** `list` with the item at `index` moved one place up (-1) or down (+1); unchanged at either end. */
export function moveItem<T>(list: readonly T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return [...list]
  const next = [...list]
  const [item] = next.splice(index, 1)
  next.splice(target, 0, item as T)
  return next
}
