import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/schema'
import type { SessionRun } from '@/db/types'
import type { NovenaFile } from '@/domain/novena/types'
import { resetDb } from '@/test/db'
import { setNovenaAside, startNovenaDay } from './novenas'
import { finishRun, recordAttempt, type Evaluation } from './practice'
import { updateAppSettings } from './settings'

const ok: Evaluation = { accepted: true, coverage: 1, extra: 0, wrong: 0, transcript: 'ok' }
const on = (day: number, minute = 0) => new Date(2026, 11, day, 12, minute).getTime()
const NOVENA: NovenaFile = {
  id: 'st-jude',
  lang: 'en',
  title: 'Novena to St. Jude',
  days: 2,
  texts: [{ sentences: ['Saint Jude, pray for me.', '[… name your request]', 'Amen to that.'] }],
}
const start = (at: number) => startNovenaDay(NOVENA, (day) => `St. Jude · day ${day}`, at)
const say = async (run: SessionRun, at: number) => {
  for (let entryIndex = 0; entryIndex < run.plan.length; entryIndex++) {
    await recordAttempt({ runId: run.id, entryIndex, evaluation: { ...ok, transcript: entryIndex === 1 ? '' : 'ok' }, engine: 'webspeech', durationMs: 10, now: at })
  }
  return finishRun(run.id, at)
}

beforeEach(async () => {
  await resetDb()
  await updateAppSettings({ dayStartHour: 3, dailyGoal: 50 })
})

describe('praying a novena (DECISIONS #182)', () => {
  it('starts the due day as a hidden text and counts it once a calendar day', async () => {
    const run = await start(on(1))
    expect(await db.texts.get('novena:en.st-jude.0')).toMatchObject({ source: 'novena', title: 'St. Jude · day 1', novena: { id: 'st-jude', day: 1, of: 2 } })
    expect((await say(run, on(1, 5))).novenaDay).toEqual({ counted: true, finished: false })
    expect((await say(await start(on(1, 10)), on(1, 15))).novenaDay).toEqual({ counted: false, finished: false })
    expect(await db.novenas.get('st-jude')).toMatchObject({ days: ['2026-12-01'], prayed: 1, rounds: 0 })
    // Not a text one repeats: no per-text achievements for it.
    expect(await db.achievements.filter((row) => row.textId !== undefined).count()).toBe(0)
    expect(await db.achievements.get('novena.day.1')).toBeDefined()
  })

  it('ends after the last day, in the same text, and leaves own words out of the review', async () => {
    await say(await start(on(1)), on(1))
    const second = await start(on(3))
    expect(second.title).toBe('St. Jude · day 2')
    expect((await say(second, on(3))).novenaDay).toEqual({ counted: true, finished: true })
    expect(await db.novenas.get('st-jude')).toMatchObject({ rounds: 1, prayed: 2 })
    expect(await db.segments.where('textId').equals('novena:en.st-jude.0').count()).toBe(3)
    expect((await db.recitations.toArray()).map((row) => row.sentences.length)).toEqual([2, 2])
  })

  it('set aside begins again at day 1 and keeps what was prayed', async () => {
    await say(await start(on(1)), on(1))
    await setNovenaAside('st-jude', on(2))
    expect(await db.novenas.get('st-jude')).toMatchObject({ days: [], prayed: 1 })
    expect((await start(on(2))).title).toBe('St. Jude · day 1')
  })
})
