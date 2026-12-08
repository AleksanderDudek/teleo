import Dexie from 'dexie'
import { db } from '@/db/schema'
import type { Segment, TextItem } from '@/db/types'
import type { OwnPrayer } from '@/domain/share/prayerLink'
import { countWords } from '@/domain/text/countWords'
import { needsOf } from '@/domain/text/needs'
import type { Lang, SplitMode, TextType } from '@/domain/types'
import { newId } from '@/lib/id'
import { evaluateGlobalAchievements } from './progress'

export const MAX_TITLE_LENGTH = 120
export const MAX_SEGMENTS = 150
export const MAX_SEGMENT_WORDS = 80

export type TextValidationCode = 'titleEmpty' | 'titleTooLong' | 'noSegments' | 'tooManySegments' | 'segmentTooLong' | 'segmentEmpty' | 'notEditable'

export class TextValidationError extends Error {
  readonly code: TextValidationCode
  constructor(code: TextValidationCode) {
    super(`Invalid text: ${code}`)
    this.name = 'TextValidationError'
    this.code = code
  }
}

export interface TextInput {
  title: string
  type: TextType
  lang: Lang
  splitMode: SplitMode
  /** Final segment list confirmed in the editor. */
  segments: string[]
  tags?: string[]
  /** What it is prayed for (need ids); unknown ids are dropped. Omitted on update: the text keeps its own. */
  needs?: string[]
  /** A builtin's note, carried into a personal copy (DECISIONS #132); not edited, kept on update. */
  note?: string
}

function validate(input: TextInput): string[] {
  const title = input.title.trim()
  if (!title) throw new TextValidationError('titleEmpty')
  if (title.length > MAX_TITLE_LENGTH) throw new TextValidationError('titleTooLong')
  const segments = input.segments.map((s) => s.trim())
  if (segments.length === 0) throw new TextValidationError('noSegments')
  if (segments.length > MAX_SEGMENTS) throw new TextValidationError('tooManySegments')
  for (const segment of segments) {
    if (countWords(segment) === 0) throw new TextValidationError('segmentEmpty')
    if (countWords(segment) > MAX_SEGMENT_WORDS) throw new TextValidationError('segmentTooLong')
  }
  return segments
}

const joinBody = (segments: readonly string[], mode: SplitMode) => segments.join(mode === 'line' ? '\n' : ' ')

/** Active (non-archived) segments of a text in reading order. */
export async function getActiveSegments(textId: string): Promise<Segment[]> {
  return db.segments
    .where('[textId+order]')
    .between([textId, Dexie.minKey], [textId, Dexie.maxKey])
    .filter((segment) => !segment.archived)
    .toArray()
}

async function hasAttempts(segmentId: string): Promise<boolean> {
  return (await db.attempts.where('segmentId').equals(segmentId).limit(1).count()) > 0
}

/** Segments still needed by a session that can be resumed. */
async function segmentsInUnfinishedRuns(): Promise<Set<string>> {
  const runs = await db.sessionRuns.where('status').anyOf('in_progress', 'partial').toArray()
  return new Set(runs.flatMap((run) => run.plan.map((entry) => entry.segmentId)))
}

/** A fresh active segment. */
export const newSegment = (textId: string, order: number, content: string): Segment => ({
  id: newId(),
  textId,
  order,
  content,
  wordCount: countWords(content),
  archived: false,
})

/** Tables `replaceSegments` touches — include them in the caller's transaction. */
export const SEGMENT_EDIT_TABLES = [db.texts, db.segments, db.attempts, db.sessionRuns] as const

/**
 * Replaces the active segments of a text while preserving history (spec §10):
 * unchanged sentences keep their ids (and attempt history); segments that were
 * removed or edited are archived when they were ever spoken or an unfinished
 * session still needs them (so it can be resumed), deleted otherwise.
 * Must run inside a transaction covering {@link SEGMENT_EDIT_TABLES}. `active` — the text's active segments in
 * order, when the caller already read them (seeding reads all builtins at once).
 */
export async function replaceSegments(
  textId: string,
  contents: readonly string[],
  active?: readonly Segment[],
): Promise<Segment[]> {
  const pool = new Map<string, Segment[]>()
  for (const segment of active ?? (await getActiveSegments(textId))) {
    const queue = pool.get(segment.content)
    if (queue) queue.push(segment)
    else pool.set(segment.content, [segment])
  }

  // Only new or moved segments are written: re-seeding hundreds of unchanged builtins stays cheap.
  const writes: Segment[] = []
  const next: Segment[] = contents.map((content, order) => {
    const reused = pool.get(content)?.shift()
    const segment = reused ? { ...reused, order } : newSegment(textId, order, content)
    if (reused?.order !== order) writes.push(segment)
    return segment
  })

  const leftovers = [...pool.values()].flat()
  const needed = leftovers.length > 0 ? await segmentsInUnfinishedRuns() : new Set<string>()
  for (const leftover of leftovers) {
    if (needed.has(leftover.id) || (await hasAttempts(leftover.id))) await db.segments.put({ ...leftover, archived: true })
    else await db.segments.delete(leftover.id)
  }
  await db.segments.bulkPut(writes)
  return next
}

export async function createText(input: TextInput, now = Date.now()): Promise<TextItem> {
  const segments = validate(input)
  const text: TextItem = {
    id: newId(),
    title: input.title.trim(),
    type: input.type,
    lang: input.lang,
    body: joinBody(segments, input.splitMode),
    source: 'user',
    tags: input.tags ?? [],
    needs: needsOf(input),
    archived: false,
    splitMode: input.splitMode,
    createdAt: now,
    updatedAt: now,
    ...(input.note ? { note: input.note } : {}),
  }
  await db.transaction('rw', SEGMENT_EDIT_TABLES, async () => {
    await db.texts.add(text)
    await replaceSegments(text.id, segments)
  })
  await evaluateGlobalAchievements(now) // `create.1` / `create.5`
  return text
}

/** Edits a user text. Repetition counters and history are kept (typo fixes never cost progress). */
export async function updateText(textId: string, input: TextInput, now = Date.now()): Promise<TextItem> {
  const segments = validate(input)
  return db.transaction('rw', SEGMENT_EDIT_TABLES, async () => {
    const existing = await db.texts.get(textId)
    if (!existing || existing.source !== 'user') throw new TextValidationError('notEditable')
    const text: TextItem = {
      ...existing,
      title: input.title.trim(),
      type: input.type,
      lang: input.lang,
      splitMode: input.splitMode,
      tags: input.tags ?? existing.tags,
      needs: input.needs ? needsOf(input) : existing.needs,
      body: joinBody(segments, input.splitMode),
      updatedAt: now,
    }
    await db.texts.put(text)
    await replaceSegments(textId, segments)
    return text
  })
}

export async function setTextArchived(textId: string, archived: boolean, now = Date.now()): Promise<void> {
  await db.texts.update(textId, { archived, updatedAt: now })
}

/** Builtin texts are read-only; editing starts from a personal copy. */
export async function copyTextAsOwn(textId: string, title: string, now = Date.now()): Promise<TextItem> {
  const source = await db.texts.get(textId)
  if (!source) throw new TextValidationError('notEditable')
  const segments = (await getActiveSegments(textId)).map((s) => s.content)
  return createText(
    { title, type: source.type, lang: source.lang, splitMode: source.splitMode, segments, tags: source.tags, needs: source.needs, note: source.note },
    now,
  )
}

/**
 * Deletes a user text with its segments, per-text stats, per-text achievements and daily tasks (with their log),
 * and removes it from session templates. Attempts, daily stats and XP stay: they are history, not properties of the
 * text (DECISIONS #28).
 */
export async function deleteUserText(textId: string): Promise<void> {
  await db.transaction('rw', [db.texts, db.segments, db.textStats, db.achievements, db.sessionTemplates, db.tasks, db.taskLog, db.favorites], async () => {
    const text = await db.texts.get(textId)
    if (!text || text.source !== 'user') throw new TextValidationError('notEditable')
    await db.texts.delete(textId)
    // Its star goes with it; its saved sentences stay, with their words and its title (DECISIONS #154).
    await db.favorites.delete(textId)
    await db.segments.where('textId').equals(textId).delete()
    await db.textStats.delete(textId)
    await db.achievements.where('textId').equals(textId).delete()
    const taskIds = await db.tasks.where('textId').equals(textId).primaryKeys()
    await db.taskLog.where('taskId').anyOf(taskIds).delete()
    await db.tasks.bulkDelete(taskIds)
    await db.sessionTemplates.toCollection().modify((template) => {
      template.items = template.items.filter((item) => item.textId !== textId)
    })
  })
}

/** A text as it travels in a shared link (DECISIONS #149): what the editor needs to make it again. */
export async function ownPrayerOf(textId: string): Promise<OwnPrayer | null> {
  const text = await db.texts.get(textId)
  if (!text) return null
  const sentences = (await getActiveSegments(textId)).map((segment) => segment.content)
  const needs = needsOf(text)
  return {
    title: text.title,
    lang: text.lang,
    type: text.type,
    splitMode: text.splitMode,
    sentences,
    ...(needs.length ? { needs } : {}),
    ...(text.note ? { note: text.note } : {}),
  }
}

/**
 * A prayer received in a link becomes an own text — unless the same words are already among one's own prayers under
 * the same title (a link opened twice), which is then returned.
 */
export async function addSharedPrayer(prayer: OwnPrayer, now = Date.now()): Promise<{ text: TextItem; added: boolean }> {
  const body = joinBody(prayer.sentences.map((sentence) => sentence.trim()), prayer.splitMode)
  const existing = await db.texts
    .where('source')
    .equals('user')
    .filter((text) => text.title === prayer.title.trim() && text.lang === prayer.lang && text.body === body)
    .first()
  if (existing) return { text: existing, added: false }
  const text = await createText(
    {
      title: prayer.title,
      type: prayer.type,
      lang: prayer.lang,
      splitMode: prayer.splitMode,
      segments: prayer.sentences,
      needs: prayer.needs,
      note: prayer.note,
    },
    now,
  )
  return { text, added: true }
}
