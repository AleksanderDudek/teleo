import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/schema'
import type { SessionRun } from '@/db/types'
import type { NovenaFile } from '@/domain/novena/types'
import { resetDb } from '@/test/db'
import { hasOwnData } from './backup'
import { createExperiment, deleteExperiment, ExperimentError, saveExperimentNote, startExperimentDay, stopExperiment } from './experiments'
import { saveIntention } from './intentions'
import { finishRun, recordAttempt, type Evaluation } from './practice'
import { startRun } from './sessions'
import { updateAppSettings } from './settings'
import { createText } from './texts'

const ok: Evaluation = { accepted: true, coverage: 1, extra: 0, wrong: 0, transcript: 'ok' }
const on = (day: number, minute = 0) => new Date(2027, 0, day, 12, minute).getTime()
const NOVENA: NovenaFile = {
  id: 'st-jude',
  lang: 'en',
  title: 'Novena to St. Jude',
  days: 2,
  texts: [{ sentences: ['Saint Jude, pray for me.', '[… name your request]', 'Amen to that.'] }],
}
const prayer = (...segments: string[]) => createText({ title: 'Psalm', type: 'prayer', lang: 'en', splitMode: 'sentence', segments })
const begin = async (intention = 'peace at home', days = 7, ...segments: string[]) => {
  const text = await prayer(...(segments.length > 0 ? segments : ['Have mercy on me.']))
  return { text, e: await createExperiment({ prayer: { kind: 'text', textId: text.id }, title: text.title, days, intention }, on(1)) }
}
const start = (id: string, at: number) => startExperimentDay(id, { fallbackPrompt: 'your request' }, at)
const say = async (run: SessionRun, at: number) => {
  for (let entryIndex = 0; entryIndex < run.plan.length; entryIndex++) {
    await recordAttempt({ runId: run.id, entryIndex, evaluation: ok, engine: 'webspeech', durationMs: 10, now: at })
  }
  return finishRun(run.id, at)
}

beforeEach(async () => {
  await resetDb()
  await updateAppSettings({ dayStartHour: 3, dailyGoal: 50 })
})

describe('a run that belongs to an experiment', () => {
  it('is made of the items it is given', async () => {
    const first = await prayer('Have mercy on me.', 'Wash me.')
    const second = await prayer('[… peace at home]')
    const run = await startRun({ kind: 'experiment', experimentId: 'e1', title: 'Psalm', items: [{ textId: first.id, repeat: 1 }, { textId: second.id, repeat: 1 }] })
    expect(run).toMatchObject({ experimentId: 'e1', title: 'Psalm', mode: 'read' })
    expect(run.textId).toBeUndefined()
    expect(run.plan.map((entry) => entry.textId)).toEqual([first.id, first.id, second.id])
  })
})

describe('prayer experiments (DECISIONS #188)', () => {
  it('creates an experiment starting today, which is the user’s own data', async () => {
    const { e } = await begin('  peace   at home ', 30)
    expect(e).toMatchObject({ lang: 'en', title: 'Psalm', intention: 'peace at home', startDay: '2027-01-01', days: 30, prayed: [], notes: {} })
    expect(await db.experiments.get(e.id)).toEqual(e)
    expect(await hasOwnData()).toBe(true)
  })

  it('refuses a prayer that is not there', async () => {
    await expect(createExperiment({ prayer: { kind: 'text', textId: 'nope' }, title: 'x', days: 7, intention: '' }, on(1))).rejects.toMatchObject({ code: 'noPrayer' })
  })

  it('plays the prayer itself, then a hidden moment holding the intention', async () => {
    const { text, e } = await begin('peace at home', 7, 'Have mercy on me.', 'Wash me.')
    const run = await start(e.id, on(1))
    const request = await db.texts.get(`experiment:${e.id}.request`)
    expect(request).toMatchObject({ source: 'experiment', lang: 'en', body: '[… peace at home]' })
    expect(run.experimentId).toBe(e.id)
    expect(run.plan.map((entry) => entry.textId)).toEqual([text.id, text.id, request!.id])
  })

  it('asks in general words when no intention was written', async () => {
    const { e } = await begin('')
    await start(e.id, on(1))
    expect((await db.texts.get(`experiment:${e.id}.request`))?.body).toBe('[… your request]')
  })

  it('rewrites the moment when the intention changes, keeping one sentence', async () => {
    const { e } = await begin('peace')
    await start(e.id, on(1))
    await saveIntention(e.intentionId!, { title: 'healing', body: 'Of body\nand of mind.', photos: [] }, on(1, 1))
    await start(e.id, on(1, 2))
    const id = `experiment:${e.id}.request`
    expect((await db.texts.get(id))?.body).toBe('[… healing]')
    expect((await db.segments.where('textId').equals(id).toArray()).filter((s) => !s.archived).map((s) => s.content)).toEqual(['[… healing]'])
  })

  it('adds no step to a prayer with a moment of its own', async () => {
    const { text, e } = await begin('peace', 7, 'Have mercy on me.', '[… name your request]')
    const run = await start(e.id, on(1))
    expect(new Set(run.plan.map((entry) => entry.textId))).toEqual(new Set([text.id]))
    expect(await db.texts.get(`experiment:${e.id}.request`)).toBeUndefined()
  })

  it('prays a novena in its own hidden text, in rounds, and leaves the novenas table alone', async () => {
    const e = await createExperiment({ prayer: { kind: 'novena', novenaId: 'st-jude' }, title: 'Novena to St. Jude', days: 6, intention: '' }, on(1))
    const novena = { file: NOVENA, titleOf: (day: number) => `St. Jude · day ${day}` }
    const startNovena = (at: number) => startExperimentDay(e.id, { fallbackPrompt: 'r', novena }, at)
    const first = await startNovena(on(1))
    const text = await db.texts.get(`experiment:${e.id}.novena.0`)
    expect(text).toMatchObject({ source: 'experiment', title: 'St. Jude · day 1' })
    expect(text?.novena).toBeUndefined()
    expect(first.plan).toHaveLength(3)
    expect((await say(first, on(1))).novenaDay).toBeUndefined()
    // A day missed: the second day's words follow, then the round begins again.
    expect((await db.texts.get((await startNovena(on(3))).plan[0]!.textId))?.title).toBe('St. Jude · day 2')
    await say(await startNovena(on(3, 1)), on(3, 2))
    expect((await db.texts.get((await startNovena(on(4))).plan[0]!.textId))?.title).toBe('St. Jude · day 1')
    expect(await db.novenas.count()).toBe(0)
    await expect(startExperimentDay(e.id, { fallbackPrompt: 'r' }, on(4))).rejects.toMatchObject({ code: 'noPrayer' })
  })

  it('counts the day once when the run is gone through, and says when it was the last', async () => {
    const { e } = await begin('peace', 2)
    expect((await say(await start(e.id, on(1)), on(1))).experimentDay).toEqual({ id: e.id, counted: true, finished: false })
    expect((await say(await start(e.id, on(1, 5)), on(1, 6))).experimentDay).toEqual({ id: e.id, counted: false, finished: false })
    expect((await say(await start(e.id, on(2)), on(2))).experimentDay).toEqual({ id: e.id, counted: true, finished: true })
    expect((await db.experiments.get(e.id))?.prayed).toEqual(['2027-01-01', '2027-01-02'])
    // The closing moment is not a text one repeats or reviews.
    expect(await db.recitations.where('textId').equals(`experiment:${e.id}.request`).count()).toBe(0)
    expect(await db.achievements.filter((row) => row.textId === `experiment:${e.id}.request`).count()).toBe(0)
  })

  it('does not count a run left with sentences still to say', async () => {
    const { e } = await begin('', 7, 'Have mercy on me.', 'Wash me.')
    const run = await start(e.id, on(1))
    expect((await finishRun(run.id, on(1))).experimentDay).toBeUndefined()
    expect((await db.experiments.get(e.id))?.prayed).toEqual([])
  })

  it('does not start once the period is over or the experiment is stopped', async () => {
    const { e } = await begin()
    await expect(start(e.id, on(8))).rejects.toBeInstanceOf(ExperimentError)
    await stopExperiment(e.id, on(2))
    expect((await db.experiments.get(e.id))?.stoppedDay).toBe('2027-01-02')
    await expect(start(e.id, on(3))).rejects.toMatchObject({ code: 'ended' })
  })

  it('keeps a note per day, never for a day ahead', async () => {
    const { e } = await begin()
    await saveExperimentNote(e.id, '2027-01-01', 'calm evening', on(2))
    await saveExperimentNote(e.id, '2027-01-05', 'too early', on(2))
    expect((await db.experiments.get(e.id))?.notes).toEqual({ '2027-01-01': 'calm evening' })
  })

  it('deletes the experiment with its hidden texts and their sentences, never the prayer', async () => {
    const { text, e } = await begin()
    await start(e.id, on(1))
    await deleteExperiment(e.id)
    expect(await db.experiments.count()).toBe(0)
    expect(await db.texts.get(`experiment:${e.id}.request`)).toBeUndefined()
    expect(await db.segments.where('textId').equals(`experiment:${e.id}.request`).count()).toBe(0)
    expect(await db.texts.get(text.id)).toBeDefined()
  })
})
