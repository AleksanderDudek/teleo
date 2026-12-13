import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/schema'
import type { CourseLesson } from '@/domain/course/types'
import { resetDb } from '@/test/db'
import { lessonTextId, startLessonPrayer, writeLessonPrayer } from './course'
import { finishRun, recordAttempt, skipEntry, type Evaluation } from './practice'
import { updateAppSettings } from './settings'

const ok: Evaluation = { accepted: true, coverage: 1, extra: 0, wrong: 0, transcript: 'ok' }
const bad: Evaluation = { accepted: false, coverage: 0.2, extra: 2, wrong: 0, transcript: 'no' }
const at = (minute: number) => new Date(2026, 11, 13, 12, minute).getTime()

const LESSON: CourseLesson = {
  id: 'new-birth',
  module: 'start',
  title: 'Nowe narodzenie',
  prayerTitle: 'Modlitwa grzesznika',
  reading: ['Tekst.'],
  task: 'Módl się.',
  today: 'Dziś.',
  prayer: [
    'Panie Jezu, przychodzę do Ciebie.',
    { m: 'Zgrzeszyłem przeciwko Tobie.', f: 'Zgrzeszyłam przeciwko Tobie.', n: 'Mój grzech jest przed Tobą.' },
    'W imię Jezusa, amen.',
  ],
}
const input = { lang: 'pl' as const, lesson: LESSON, number: 1, of: 85, title: 'Lekcja 1 · Modlitwa grzesznika' }
const id = lessonTextId('pl', 'new-birth')

beforeEach(async () => {
  await resetDb()
  await updateAppSettings({ dayStartHour: 3, dailyGoal: 50 })
})

describe('a lesson prayer', () => {
  it('becomes a hidden text of its sentences in the speaker’s form, and is started as a run', async () => {
    await updateAppSettings({ grammaticalForm: 'f' })
    const run = await startLessonPrayer(input, at(0))
    const text = await db.texts.get(id)
    expect(text).toMatchObject({ source: 'course', lang: 'pl', type: 'prayer', title: 'Lekcja 1 · Modlitwa grzesznika', course: { lesson: 'new-birth', number: 1, of: 85 } })
    const segments = await db.segments.where('textId').equals(id).sortBy('order')
    expect(segments.map((s) => s.content)).toEqual(['Panie Jezu, przychodzę do Ciebie.', 'Zgrzeszyłam przeciwko Tobie.', 'W imię Jezusa, amen.'])
    expect(run).toMatchObject({ textId: id, title: 'Lekcja 1 · Modlitwa grzesznika' })
    expect(run.plan).toHaveLength(3)
  })

  it('is reused on a later start and only changed sentences are replaced', async () => {
    await writeLessonPrayer(input, 'm', at(0))
    const before = await db.segments.where('textId').equals(id).sortBy('order')
    await writeLessonPrayer(input, 'm', at(1))
    expect(await db.texts.where('source').equals('course').count()).toBe(1)
    const changed = { ...input, of: 86, lesson: { ...LESSON, prayer: ['Panie Jezu, przychodzę do Ciebie.', 'Dziękuję Ci.', 'W imię Jezusa, amen.'] } }
    const text = await writeLessonPrayer(changed, 'm', at(2))
    const after = await db.segments.where('textId').equals(id).filter((s) => !s.archived).sortBy('order')
    expect(after.map((s) => s.content)).toEqual(['Panie Jezu, przychodzę do Ciebie.', 'Dziękuję Ci.', 'W imię Jezusa, amen.'])
    expect(after[0]?.id).toBe(before[0]?.id)
    expect(after[2]?.id).toBe(before[2]?.id)
    expect(text).toMatchObject({ body: 'Panie Jezu, przychodzę do Ciebie. Dziękuję Ci. W imię Jezusa, amen.', course: { of: 86 } })
  })
})

describe('finishing a lesson prayer', () => {
  it('records the lesson once, with no per-text achievements', async () => {
    const run = await startLessonPrayer(input, at(0))
    for (let i = 0; i < run.plan.length; i++) await recordAttempt({ runId: run.id, entryIndex: i, evaluation: ok, engine: 'webspeech', durationMs: 1, now: at(i + 1) })
    const outcome = await finishRun(run.id, at(5))
    expect(outcome.courseLesson).toEqual({ lessonId: 'new-birth', first: true })
    expect(await db.courseLessons.get('pl.new-birth')).toMatchObject({ lang: 'pl', lessonId: 'new-birth', dayKey: '2026-12-13', skipped: 0, completedAt: at(5) })
    const keys = (await db.achievements.toCollection().primaryKeys()) as string[]
    expect(keys.filter((k) => k.includes('course:'))).toEqual([])
    // The course's own first step is counted (DECISIONS #163).
    expect(keys).toContain('course.lessons.1')
    expect(outcome.unlocked.map((u) => u.ruleId)).toContain('course.lessons.1')

    const again = await startLessonPrayer(input, at(10))
    for (let i = 0; i < again.plan.length; i++) await recordAttempt({ runId: again.id, entryIndex: i, evaluation: ok, engine: 'webspeech', durationMs: 1, now: at(11 + i) })
    expect((await finishRun(again.id, at(20))).courseLesson).toEqual({ lessonId: 'new-birth', first: false })
    expect(await db.courseLessons.get('pl.new-birth')).toMatchObject({ completedAt: at(5) })
  })

  it('counts a prayer with a sentence skipped after three tries, but not one left unfinished', async () => {
    const run = await startLessonPrayer(input, at(0))
    await recordAttempt({ runId: run.id, entryIndex: 0, evaluation: ok, engine: 'webspeech', durationMs: 1, now: at(1) })
    for (let i = 0; i < 3; i++) await recordAttempt({ runId: run.id, entryIndex: 1, evaluation: bad, engine: 'webspeech', durationMs: 1, now: at(2) })
    await skipEntry(run.id, 1, at(3))
    await recordAttempt({ runId: run.id, entryIndex: 2, evaluation: ok, engine: 'webspeech', durationMs: 1, now: at(4) })
    await finishRun(run.id, at(5))
    expect(await db.courseLessons.get('pl.new-birth')).toMatchObject({ skipped: 1 })

    await db.courseLessons.clear()
    const partial = await startLessonPrayer(input, at(10))
    await recordAttempt({ runId: partial.id, entryIndex: 0, evaluation: ok, engine: 'webspeech', durationMs: 1, now: at(11) })
    expect((await finishRun(partial.id, at(12))).courseLesson).toBeUndefined()
    expect(await db.courseLessons.count()).toBe(0)
  })

  it('never lists the prayer in the library', async () => {
    const { isListedText } = await import('@/domain/text/visibility')
    await writeLessonPrayer(input, 'n', at(0))
    const text = await db.texts.get(id)
    expect(text && isListedText(text, 'pl')).toBe(false)
  })
})
