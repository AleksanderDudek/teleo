import { joinSegments } from '@/content'
import { db } from '@/db/schema'
import type { NovenaRow, SessionRun, TextItem } from '@/db/types'
import { daySentences, novenaDays, novenaStanding, textIndexOf, withDayPrayed } from '@/domain/novena/progress'
import type { NovenaFile } from '@/domain/novena/types'
import { dayKeyFor } from '@/domain/time/dayKey'
import type { DayKey, GrammaticalForm, Lang } from '@/domain/types'
import { startRun } from './sessions'
import { readSettings } from './settings'
import { newSegment, replaceSegments } from './texts'

const loaded = new Map<string, Promise<NovenaFile>>()

/** A novena's words: same-origin JSON, kept by the service worker once opened, so it can be prayed offline. */
export function loadNovena(lang: Lang, id: string): Promise<NovenaFile> {
  const path = `${lang}/${encodeURIComponent(id)}.json`
  let request = loaded.get(path)
  if (!request) {
    request = fetch(`${import.meta.env.BASE_URL}novenas/${path}`).then((response) => {
      if (!response.ok) throw new Error(`novenas/${path}: HTTP ${response.status}`)
      return response.json() as Promise<NovenaFile>
    })
    // A failed request (offline, before it was cached) is not remembered.
    request.catch(() => loaded.delete(path))
    loaded.set(path, request)
  }
  return request
}

/** Days with the same words share one text, so its sentences keep their history through the novena. */
export const novenaTextId = (lang: Lang, id: string, textIndex: number) => `novena:${lang}.${id}.${textIndex}`

/** Writes a day's words as a hidden text (`source: 'novena'`), as a lesson's prayer is written (DECISIONS #163). */
export async function writeNovenaDay(file: NovenaFile, day: number, title: string, form: GrammaticalForm, now = Date.now()): Promise<TextItem> {
  const id = novenaTextId(file.lang, file.id, textIndexOf(file, day))
  const sentences = daySentences(file, day, form)
  const body = joinSegments(sentences, 'sentence')
  const novena = { id: file.id, day, of: novenaDays(file) }
  return db.transaction('rw', [db.texts, db.segments, db.attempts, db.sessionRuns], async () => {
    const existing = await db.texts.get(id)
    if (existing) {
      const updated: TextItem = { ...existing, title, body, novena, updatedAt: now }
      if (existing.body !== body) await replaceSegments(id, sentences)
      await db.texts.put(updated)
      return updated
    }
    const text: TextItem = {
      id,
      title,
      type: 'prayer',
      lang: file.lang,
      body,
      source: 'novena',
      tags: [],
      archived: false,
      splitMode: 'sentence',
      createdAt: now,
      updatedAt: now,
      novena,
    }
    await db.texts.add(text)
    await db.segments.bulkAdd(sentences.map((content, order) => newSegment(id, order, content)))
    return text
  })
}

/** Starts the day that is due (today's again when it is prayed) as an ordinary run. */
export async function startNovenaDay(file: NovenaFile, titleOf: (day: number) => string, now = Date.now()): Promise<SessionRun> {
  const { app } = await readSettings()
  const { day } = novenaStanding(await db.novenas.get(file.id), novenaDays(file), dayKeyFor(now, app.dayStartHour))
  const text = await writeNovenaDay(file, day, titleOf(day), app.grammaticalForm, now)
  return startRun({ kind: 'text', textId: text.id }, now)
}

/** Counts a day gone through to the end. Call inside the transaction that ends the run; says whether it counted now. */
export async function countNovenaDay(novena: NonNullable<TextItem['novena']>, today: DayKey, now: number): Promise<{ counted: boolean; finished: boolean }> {
  const row = await db.novenas.get(novena.id)
  const next = withDayPrayed(row, { novenaId: novena.id, day: novena.day, total: novena.of, today, now })
  if (!next || next === row) return { counted: false, finished: false }
  await db.novenas.put(next)
  return { counted: true, finished: next.rounds > (row?.rounds ?? 0) }
}

/** Sets a novena aside: the round under way is dropped; rounds and days already prayed stay counted. */
export async function setNovenaAside(id: string, now = Date.now()): Promise<void> {
  await db.novenas.where('novenaId').equals(id).modify((row: NovenaRow) => {
    row.days = []
    row.updatedAt = now
  })
}
