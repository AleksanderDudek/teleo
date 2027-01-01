import { joinSegments } from '@/content'
import { db } from '@/db/schema'
import type { ExperimentRow, SessionRun, TextItem } from '@/db/types'
import {
  clampDays,
  experimentStanding,
  INTENTION_MAX,
  needsRequestStep,
  novenaDayOf,
  requestSentence,
  withDayPrayed,
  withNote,
  type ExperimentPrayer,
} from '@/domain/experiment/rules'
import { daySentences, novenaDays, textIndexOf } from '@/domain/novena/progress'
import { cleanBody, intentionTitle } from '@/domain/intention/rules'
import type { NovenaFile } from '@/domain/novena/types'
import type { TemplateItem } from '@/domain/session/types'
import { dayKeyFor } from '@/domain/time/dayKey'
import type { DayKey, Lang } from '@/domain/types'
import { newId } from '@/lib/id'
import { createIntention } from './intentions'
import { startRun } from './sessions'
import { readSettings } from './settings'
import { getActiveSegments, newSegment, replaceSegments } from './texts'

/*
 * Prayer experiments (DECISIONS #188): the rows, the hidden texts a day needs, and the run that prays it. Rules live in
 * `src/domain/experiment/rules.ts`.
 */

export type ExperimentErrorCode = 'noPrayer' | 'notFound' | 'ended' | 'noIntention'

export class ExperimentError extends Error {
  readonly code: ExperimentErrorCode
  constructor(code: ExperimentErrorCode) {
    super(`Experiment error: ${code}`)
    this.name = 'ExperimentError'
    this.code = code
  }
}


export interface ExperimentInput {
  prayer: ExperimentPrayer
  /** The prayer's title, kept in the row. */
  title: string
  days: number
  /** Words written in the form: kept as a new intention of the dream gallery (DECISIONS #189). */
  intention: string
  /** An intention of the gallery instead. */
  intentionId?: string
}

export async function createExperiment(input: ExperimentInput, now = Date.now()): Promise<ExperimentRow> {
  const { app } = await readSettings()
  let lang: Lang = app.uiLang
  if (input.prayer.kind === 'text') {
    const text = await db.texts.get(input.prayer.textId)
    if (!text) throw new ExperimentError('noPrayer')
    lang = text.lang
  } else if (!input.prayer.novenaId) {
    throw new ExperimentError('noPrayer')
  }
  return db.transaction('rw', [db.experiments, db.intentions, db.intentionPhotos], async () => {
    let intention = input.intentionId ? await db.intentions.get(input.intentionId) : undefined
    if (input.intentionId && !intention) throw new ExperimentError('noIntention')
    if (!intention && cleanBody(input.intention)) intention = await createIntention({ title: '', body: input.intention, photos: [] }, now)
    const row: ExperimentRow = {
      id: newId(),
      lang,
      title: input.title,
      intention: intention ? intentionTitle(intention).slice(0, INTENTION_MAX) : '',
      ...(intention ? { intentionId: intention.id } : {}),
      prayer: input.prayer,
      startDay: dayKeyFor(now, app.dayStartHour),
      days: clampDays(input.days),
      prayed: [],
      notes: {},
      createdAt: now,
      updatedAt: now,
    }
    await db.experiments.add(row)
    return row
  })
}

const hiddenPrefix = (id: string) => `experiment:${id}.`
export const requestTextId = (id: string) => `${hiddenPrefix(id)}request`
export const experimentNovenaTextId = (id: string, textIndex: number) => `${hiddenPrefix(id)}novena.${textIndex}`

/** Writes (or rewrites) a hidden text of an experiment: never listed, never a text one repeats. */
async function writeHidden(id: string, lang: Lang, title: string, sentences: string[], now: number): Promise<TextItem> {
  const body = joinSegments(sentences, 'sentence')
  return db.transaction('rw', [db.texts, db.segments, db.attempts, db.sessionRuns], async () => {
    const existing = await db.texts.get(id)
    if (existing) {
      const updated: TextItem = { ...existing, title, body, updatedAt: now }
      if (existing.body !== body) await replaceSegments(id, sentences)
      await db.texts.put(updated)
      return updated
    }
    const text: TextItem = {
      id,
      title,
      type: 'prayer',
      lang,
      body,
      source: 'experiment',
      tags: [],
      archived: false,
      splitMode: 'sentence',
      createdAt: now,
      updatedAt: now,
    }
    await db.texts.add(text)
    await db.segments.bulkAdd(sentences.map((content, order) => newSegment(id, order, content)))
    return text
  })
}

export interface StartOptions {
  /** The moment's prompt when no intention was written (an i18n string: "bring your request to God"). */
  fallbackPrompt: string
  /** Needed for a novena: its words, and the title of a day in the player. */
  novena?: { file: NovenaFile; titleOf: (day: number) => string }
}

/** Prepares today's words and starts the run that prays them. */
export async function startExperimentDay(id: string, options: StartOptions, now = Date.now()): Promise<SessionRun> {
  const { app } = await readSettings()
  const row = await db.experiments.get(id)
  if (!row) throw new ExperimentError('notFound')
  const today = dayKeyFor(now, app.dayStartHour)
  if (experimentStanding(row, today).state !== 'active') throw new ExperimentError('ended')

  let items: TemplateItem[]
  if (row.prayer.kind === 'text') {
    const text = await db.texts.get(row.prayer.textId)
    if (!text) throw new ExperimentError('noPrayer')
    items = [{ textId: text.id, repeat: 1 }]
    const sentences = (await getActiveSegments(text.id)).map((segment) => segment.content)
    if (needsRequestStep(row.prayer, sentences)) {
      const request = await writeHidden(requestTextId(id), row.lang, row.title, [requestSentence(row.intention, options.fallbackPrompt)], now)
      items.push({ textId: request.id, repeat: 1 })
    }
  } else {
    if (!options.novena) throw new ExperimentError('noPrayer')
    const { file, titleOf } = options.novena
    const day = novenaDayOf(row, novenaDays(file), today)
    const text = await writeHidden(experimentNovenaTextId(id, textIndexOf(file, day)), row.lang, titleOf(day), daySentences(file, day, app.grammaticalForm), now)
    items = [{ textId: text.id, repeat: 1 }]
  }
  return startRun({ kind: 'experiment', experimentId: id, title: row.title, items }, now)
}

/** Counts today. Call inside the transaction that ends the run; says whether it counted now and whether it was the last day. */
export async function countExperimentDay(id: string, today: DayKey, now: number): Promise<{ id: string; counted: boolean; finished: boolean } | undefined> {
  const row = await db.experiments.get(id)
  if (!row) return undefined
  const next = withDayPrayed(row, today, now)
  if (next === row) return { id, counted: false, finished: false }
  await db.experiments.put(next)
  return { id, counted: true, finished: experimentStanding(next, today).left === 0 }
}

async function change(id: string, update: (row: ExperimentRow) => ExperimentRow): Promise<void> {
  await db.transaction('rw', db.experiments, async () => {
    const row = await db.experiments.get(id)
    if (!row) return
    const next = update(row)
    if (next !== row) await db.experiments.put(next)
  })
}

export async function saveExperimentNote(id: string, day: DayKey, text: string, now = Date.now()): Promise<void> {
  const { app } = await readSettings()
  const today = dayKeyFor(now, app.dayStartHour)
  await change(id, (row) => withNote(row, day, text, today, now))
}

/** Gives the experiment an intention of the dream gallery (DECISIONS #189). */
export async function setExperimentIntention(id: string, intentionId: string, now = Date.now()): Promise<void> {
  await db.transaction('rw', [db.experiments, db.intentions], async () => {
    const intention = await db.intentions.get(intentionId)
    if (!intention) throw new ExperimentError('noIntention')
    await change(id, (row) => ({ ...row, intention: intentionTitle(intention).slice(0, INTENTION_MAX), intentionId, updatedAt: now }))
  })
}

/** Ends an experiment early: what was prayed and written stays. */
export async function stopExperiment(id: string, now = Date.now()): Promise<void> {
  const { app } = await readSettings()
  const today = dayKeyFor(now, app.dayStartHour)
  await change(id, (row) => (experimentStanding(row, today).state === 'active' ? { ...row, stoppedDay: today, updatedAt: now } : row))
}

/** Removes an experiment, its notes and its hidden texts; the prayer itself and what was said stay. */
export async function deleteExperiment(id: string): Promise<void> {
  await db.transaction('rw', [db.experiments, db.texts, db.segments], async () => {
    const textIds = await db.texts.where('id').startsWith(hiddenPrefix(id)).primaryKeys()
    await db.segments.where('textId').anyOf(textIds).delete()
    await db.texts.bulkDelete(textIds)
    await db.experiments.delete(id)
  })
}
