import { db } from '@/db/schema'
import type { RecitationRow, SessionRun, TextItem } from '@/db/types'
import { blockEntries, isBlockSettled, recitationsToDrop, recitedSentences } from '@/domain/session'
import type { Checking, DayKey } from '@/domain/types'
import { newId } from '@/lib/id'

/** Tables `keepRecitation` reads and writes: part of every transaction that may settle a block. */
export const RECITATION_TABLES = [db.recitations, db.attempts, db.segments, db.texts] as const

/**
 * Whether a recitation is kept for this text (DECISIONS #148): only with transcripts saved (it is what was said) and
 * never for a Bible reading, which is read once, not repeated.
 */
export const keepsRecitations = (text: Pick<TextItem, 'source'>, saveTranscripts: boolean): boolean =>
  saveTranscripts && text.source !== 'bible'

/**
 * Keeps the recitation of `block` once the text has been gone through — every sentence said or skipped — and drops
 * the oldest beyond five. Call inside the transaction that settled the block's last sentence (RECITATION_TABLES).
 */
export async function keepRecitation(args: {
  run: SessionRun
  block: number
  text: TextItem
  checking: Checking
  dayKey: DayKey
  now: number
}): Promise<RecitationRow | undefined> {
  const { run, block, text, checking, dayKey, now } = args
  const indices = blockEntries(run.plan, block)
  if (!isBlockSettled(run.entries, indices)) return undefined
  const segmentIds = [...new Set(indices.map((index) => run.plan[index]?.segmentId ?? ''))]
  const segments = await db.segments.bulkGet(segmentIds)
  const content = new Map(segments.flatMap((segment) => (segment ? [[segment.id, segment.content] as const] : [])))
  const attempts = await db.attempts.where('sessionRunId').equals(run.id).toArray()
  const sentences = recitedSentences(indices, run.plan, run.entries, (id) => content.get(id), attempts)
  if (sentences.length === 0) return undefined
  const row: RecitationRow = {
    id: newId(),
    textId: text.id,
    sessionRunId: run.id,
    dayKey,
    endedAt: now,
    lang: text.lang,
    title: text.title,
    checking,
    sentences,
  }
  await db.recitations.add(row)
  const drop = recitationsToDrop(await db.recitations.where('textId').equals(text.id).toArray())
  if (drop.length > 0) await db.recitations.bulkDelete(drop)
  return row
}

/** A text's recitations, newest first. */
export async function recitationsOfText(textId: string): Promise<RecitationRow[]> {
  return (await db.recitations.where('textId').equals(textId).toArray()).sort((a, b) => b.endedAt - a.endedAt)
}

/** The recitations a session kept, in the order they were said. */
export async function recitationsOfRun(runId: string): Promise<RecitationRow[]> {
  return (await db.recitations.where('sessionRunId').equals(runId).toArray()).sort((a, b) => a.endedAt - b.endedAt)
}
