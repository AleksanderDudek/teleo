import { describe, expect, expectTypeOf, it } from 'vitest'
import type { DayKey } from '@/domain/types'
import { dayKeyFor } from '@/domain/time/dayKey'
import {
  BASE_GLOBAL_METRICS,
  buildGlobalMetrics,
  buildTextMetrics,
  type DailyStatsLike,
  dayMarksFrom,
  GLOBAL_METRICS,
  type GlobalMetric,
  isGlobalMetric,
  isTextMetric,
  TEXT_METRICS,
  type TextMetric,
  type TextStatsLike,
} from './metrics'

function dayRow(dayKey: DayKey, overrides: Partial<DailyStatsLike> = {}): DailyStatsLike {
  return {
    dayKey,
    segmentsAccepted: 0,
    sessionsCompleted: 0,
    goalReached: false,
    frozen: false,
    langs: [],
    morning: false,
    evening: false,
    ...overrides,
  }
}

function textStats(overrides: Partial<TextStatsLike> = {}): TextStatsLike {
  return {
    repetitions: 0,
    bestDayStreak: 0,
    perfectRuns: 0,
    bestConsecutiveFirstTry: 0,
    memoryRuns: 0,
    ...overrides,
  }
}

const NO_COUNTERS = { perfectSessions: 0, fullSessions: 0, comebacks: 0 }

describe('metric names', () => {
  it('lists the global metrics of the rule engine', () => {
    expect(BASE_GLOBAL_METRICS).toEqual([
      'bestStreak',
      'weeklyRhythmBest',
      'goalDays',
      'dailyMax',
      'totalSegments',
      'sessionsCompleted',
      'perfectSessions',
      'fullSessions',
      'morningDays',
      'eveningDays',
      'ownTexts',
      'bilingualDays',
      'comebacks',
      'level',
      'goldenDays',
      'bibleReadings',
      'bibleBooks',
      'bibleOldTestament',
      'bibleNewTestament',
      'bibleWhole',
      'goalStreakBest',
      'activeDays',
      'fullMonths',
      'activeSundays',
      'morningAndEveningDays',
      'dailySessionsMax',
      'totalRepetitions',
      'frozenDays',
      'courseLessons',
      'courseWhole',
      'novenaDays',
      'novenasFinished',
    ])
    expectTypeOf<(typeof BASE_GLOBAL_METRICS)[number]>().toEqualTypeOf<
      | 'bestStreak'
      | 'weeklyRhythmBest'
      | 'goalDays'
      | 'dailyMax'
      | 'totalSegments'
      | 'sessionsCompleted'
      | 'perfectSessions'
      | 'fullSessions'
      | 'morningDays'
      | 'eveningDays'
      | 'ownTexts'
      | 'bilingualDays'
      | 'comebacks'
      | 'level'
      | 'goldenDays'
      | 'bibleReadings'
      | 'bibleBooks'
      | 'bibleOldTestament'
      | 'bibleNewTestament'
      | 'bibleWhole'
      | 'goalStreakBest'
      | 'activeDays'
      | 'fullMonths'
      | 'activeSundays'
      | 'morningAndEveningDays'
      | 'dailySessionsMax'
      | 'totalRepetitions'
      | 'frozenDays'
      | 'courseLessons'
      | 'courseWhole'
      | 'novenaDays'
      | 'novenasFinished'
    >()
  })

  it('adds a metric per book, per division of the canon and per part of the course (DECISIONS #165)', () => {
    expect(GLOBAL_METRICS).toHaveLength(BASE_GLOBAL_METRICS.length + 66 + 8 + 9)
    expect(new Set(GLOBAL_METRICS).size).toBe(GLOBAL_METRICS.length)
    expect(GLOBAL_METRICS).toEqual(expect.arrayContaining(['bibleBook.GEN', 'bibleBook.REV', 'bibleGroup.gospels', 'coursePart.grace']))
    expectTypeOf<'bibleBook.1JN'>().toExtend<GlobalMetric>()
    expect(isGlobalMetric('bibleBook.GEN')).toBe(true)
    expect(isGlobalMetric('bibleBook.XYZ')).toBe(false)
    expect(isGlobalMetric('bibleGroup.acts')).toBe(false)
  })

  it('lists the per-text metrics', () => {
    expect(TEXT_METRICS).toEqual([
      'textRepetitions',
      'textBestDayStreak',
      'textFlawless',
      'textMemoryRuns',
      'textBestDayRepetitions',
    ])
    expectTypeOf<TextMetric>().toEqualTypeOf<
      'textRepetitions' | 'textBestDayStreak' | 'textFlawless' | 'textMemoryRuns' | 'textBestDayRepetitions'
    >()
  })

  it('tells global and text metrics apart', () => {
    expect(isGlobalMetric('bestStreak')).toBe(true)
    expect(isGlobalMetric('textRepetitions')).toBe(false)
    expect(isTextMetric('textRepetitions')).toBe(true)
    expect(isTextMetric('level')).toBe(false)
    expect(isGlobalMetric('toString')).toBe(false)
    expect(isTextMetric(7)).toBe(false)
  })
})

describe('dayMarksFrom', () => {
  it('marks days with accepted segments as active and keeps the frozen flag', () => {
    const marks = dayMarksFrom([
      dayRow('2026-09-20', { segmentsAccepted: 3 }),
      dayRow('2026-09-21', { frozen: true }),
      dayRow('2026-09-22'),
    ])
    expect([...marks]).toEqual([
      ['2026-09-20', { active: true, frozen: false }],
      ['2026-09-21', { active: false, frozen: true }],
      ['2026-09-22', { active: false, frozen: false }],
    ])
  })
})

describe('buildGlobalMetrics', () => {
  it('aggregates daily stats and passes counters through', () => {
    const daily = [
      dayRow('2026-09-20', {
        segmentsAccepted: 12,
        sessionsCompleted: 1,
        goalReached: true,
        langs: ['pl'],
        morning: true,
      }),
      dayRow('2026-09-21', {
        segmentsAccepted: 40,
        sessionsCompleted: 2,
        goalReached: true,
        langs: ['en', 'pl'],
        evening: true,
      }),
      dayRow('2026-09-22', { frozen: true }),
      dayRow('2026-09-23', { segmentsAccepted: 3, langs: ['en'], morning: true, evening: true }),
    ]
    const game = { perfectSessions: 2, fullSessions: 1, comebacks: 3 }
    const metrics = buildGlobalMetrics({ daily, game, ownTexts: 4, level: 7, today: '2026-09-23' })
    expect(metrics).toMatchObject({
      bestStreak: 3, // 20, 21, 22 (frozen), 23
      weeklyRhythmBest: 0,
      goalDays: 2,
      dailyMax: 40,
      totalSegments: 55,
      sessionsCompleted: 3,
      perfectSessions: 2,
      fullSessions: 1,
      morningDays: 2,
      eveningDays: 2,
      ownTexts: 4,
      bilingualDays: 1,
      comebacks: 3,
      level: 7,
      goldenDays: 0,
      bibleReadings: 0,
      bibleBooks: 0,
      bibleOldTestament: 0,
      bibleNewTestament: 0,
      bibleWhole: 0,
      goalStreakBest: 2, // 20, 21 met the goal; 22 frozen bridges; 23 did not meet it
      activeDays: 3,
      fullMonths: 0,
      activeSundays: 1,
      morningAndEveningDays: 1,
      dailySessionsMax: 2,
      totalRepetitions: 0,
      frozenDays: 1,
      courseLessons: 0,
      courseWhole: 0,
      novenaDays: 0,
      novenasFinished: 0,
    })
  })

  const build = (daily: DailyStatsLike[], today: DayKey = '2028-03-31', totalRepetitions?: number) =>
    buildGlobalMetrics({ daily, game: NO_COUNTERS, ownTexts: 0, level: 1, today, totalRepetitions })

  const monthOf = (year: number, month: number, days: number, overrides: Partial<DailyStatsLike> = {}) =>
    Array.from({ length: days }, (_, i) =>
      dayRow(`${year}-${String(month).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}` as DayKey, { segmentsAccepted: 1, ...overrides }),
    )

  it('is all zeros for an empty history (but the level, which starts at 1)', () => {
    const metrics = build([])
    expect(Object.entries(metrics).filter(([metric, value]) => metric !== 'level' && value !== 0)).toEqual([])
  })

  it('counts the best run of days with the goal met; a frozen day bridges it, a day short of the goal ends it', () => {
    const daily = [
      dayRow('2026-09-01', { segmentsAccepted: 10, goalReached: true }),
      dayRow('2026-09-02', { frozen: true }),
      dayRow('2026-09-03', { segmentsAccepted: 10, goalReached: true }),
      dayRow('2026-09-04', { segmentsAccepted: 10, goalReached: true }),
      dayRow('2026-09-05', { segmentsAccepted: 3 }),
      dayRow('2026-09-06', { segmentsAccepted: 10, goalReached: true }),
    ]
    expect(build(daily, '2026-09-06').goalStreakBest).toBe(3)
  })

  it('counts active days whether or not they follow each other', () => {
    const daily = [dayRow('2026-09-01', { segmentsAccepted: 1 }), dayRow('2026-09-09', { segmentsAccepted: 4 }), dayRow('2026-09-10'), dayRow('2026-09-11', { frozen: true })]
    expect(build(daily, '2026-09-11')).toMatchObject({ activeDays: 2, frozenDays: 1 })
  })

  it('counts a calendar month only when every one of its days was active — leap February too', () => {
    expect(build(monthOf(2028, 2, 29)).fullMonths).toBe(1)
    expect(build(monthOf(2028, 2, 28)).fullMonths).toBe(0)
    expect(build(monthOf(2026, 9, 30), '2026-09-30').fullMonths).toBe(1)
    expect(build([...monthOf(2026, 9, 30), ...monthOf(2026, 10, 31)], '2026-10-31').fullMonths).toBe(2)
  })

  it('does not count a month with a frozen day as full', () => {
    const september = monthOf(2026, 9, 30)
    september[14] = dayRow('2026-09-15', { frozen: true })
    expect(build(september, '2026-09-30').fullMonths).toBe(0)
  })

  it('counts Sundays by the day key, so a prayer after midnight belongs to the day before (day start 03:00)', () => {
    const sundayNight = dayKeyFor(new Date(2026, 8, 28, 1, 30).getTime(), 3) // Monday 01:30 → Sunday 27th
    expect(sundayNight).toBe('2026-09-27')
    const daily = [dayRow(sundayNight, { segmentsAccepted: 2 }), dayRow('2026-09-20', { segmentsAccepted: 1 }), dayRow('2026-09-13'), dayRow('2026-09-26', { segmentsAccepted: 5 })]
    expect(build(daily, '2026-09-28').activeSundays).toBe(2)
  })

  it('counts days with both a morning and an evening prayer, and the most sessions in one day', () => {
    const daily = [
      dayRow('2026-09-20', { segmentsAccepted: 4, morning: true, evening: true, sessionsCompleted: 3 }),
      dayRow('2026-09-21', { segmentsAccepted: 4, morning: true, sessionsCompleted: 7 }),
      dayRow('2026-09-22', { segmentsAccepted: 4, evening: true, sessionsCompleted: 1 }),
    ]
    expect(build(daily, '2026-09-22')).toMatchObject({ morningAndEveningDays: 1, dailySessionsMax: 7 })
  })

  it('passes the total of full repetitions through', () => {
    expect(build([], '2026-09-22', 120).totalRepetitions).toBe(120)
  })

  it('counts golden days: days with at least 15 minutes of reading', () => {
    const daily = [
      dayRow('2026-09-20', { segmentsAccepted: 40, readingMs: 15 * 60_000 }),
      dayRow('2026-09-21', { segmentsAccepted: 30, readingMs: 14 * 60_000 }),
      dayRow('2026-09-22', { segmentsAccepted: 90, readingMs: 40 * 60_000 }),
      dayRow('2026-09-23', { segmentsAccepted: 5 }), // written before reading time was tracked
    ]
    expect(buildGlobalMetrics({ daily, game: NO_COUNTERS, ownTexts: 0, level: 1, today: '2026-09-23' }).goldenDays).toBe(2)
  })

  it('passes the Bible progress through', () => {
    const bible = { readings: 120, books: 3, oldTestament: 0, newTestament: 1, whole: 0 }
    const metrics = buildGlobalMetrics({ daily: [], game: NO_COUNTERS, ownTexts: 0, level: 1, today: '2026-09-23', bible })
    expect(metrics).toMatchObject({ bibleReadings: 120, bibleBooks: 3, bibleOldTestament: 0, bibleNewTestament: 1, bibleWhole: 0 })
  })

  it('passes the course progress through', () => {
    const course = { lessons: 12, whole: 0 }
    const metrics = buildGlobalMetrics({ daily: [], game: NO_COUNTERS, ownTexts: 0, level: 1, today: '2026-12-13', course })
    expect(metrics).toMatchObject({ courseLessons: 12, courseWhole: 0 })
  })

  it('derives the streak metrics from active and frozen days', () => {
    const active = ['2026-09-07', '2026-09-08', '2026-09-09', '2026-09-10', '2026-09-11']
    const daily = [
      ...active.map((dayKey) => dayRow(dayKey, { segmentsAccepted: 5 })), // Mon–Fri
      dayRow('2026-09-12', { frozen: true }), // Sat
      dayRow('2026-09-13', { segmentsAccepted: 2 }), // Sun
      dayRow('2026-09-14'), // attempts but nothing accepted: breaks the chain
      dayRow('2026-09-15', { segmentsAccepted: 1 }),
    ]
    const metrics = buildGlobalMetrics({
      daily,
      game: NO_COUNTERS,
      ownTexts: 0,
      level: 1,
      today: '2026-09-15',
    })
    expect(metrics.bestStreak).toBe(6)
    expect(metrics.weeklyRhythmBest).toBe(1)
  })

  it('reads each book, division of the canon and part of the course (DECISIONS #165)', () => {
    const metrics = buildGlobalMetrics({
      daily: [],
      game: NO_COUNTERS,
      ownTexts: 0,
      level: 1,
      today: '2026-09-25',
      bible: { readings: 0, books: 0, oldTestament: 0, newTestament: 0, whole: 0, bookPercent: { MAT: 100, MRK: 100, LUK: 40, PSA: 100 } },
      course: { lessons: 3, whole: 0, parts: { start: 2, school: 1 } },
    })
    expect(metrics['bibleBook.LUK']).toBe(40)
    expect(metrics['bibleBook.GEN']).toBe(0)
    expect(metrics['bibleGroup.gospels']).toBe(2)
    expect(metrics['bibleGroup.wisdom']).toBe(1)
    expect(metrics['bibleGroup.law']).toBe(0)
    expect(metrics['coursePart.start']).toBe(2)
    expect(metrics['coursePart.grace']).toBe(0)
  })

  it('is all zeros for a new user', () => {
    const metrics = buildGlobalMetrics({
      daily: [],
      game: NO_COUNTERS,
      ownTexts: 0,
      level: 1,
      today: '2026-09-25',
    })
    expect(metrics).toEqual({ ...Object.fromEntries(GLOBAL_METRICS.map((m) => [m, 0])), level: 1 })
  })
})

describe('buildTextMetrics', () => {
  it('reads the best day of repetitions, 0 on rows written before it was tracked', () => {
    expect(buildTextMetrics(textStats({ bestDayRepetitions: 11 }), 3).textBestDayRepetitions).toBe(11)
    expect(buildTextMetrics(textStats(), 3).textBestDayRepetitions).toBe(0)
  })

  it('passes the per-text counters through', () => {
    const stats = textStats({ repetitions: 88, bestDayStreak: 12, memoryRuns: 2 })
    expect(buildTextMetrics(stats, 4)).toEqual({
      textRepetitions: 88,
      textBestDayStreak: 12,
      textFlawless: 0,
      textMemoryRuns: 2,
      textBestDayRepetitions: 0,
    })
  })

  it('makes a multi-segment text flawless after one perfect run', () => {
    expect(buildTextMetrics(textStats({ perfectRuns: 1 }), 3).textFlawless).toBe(1)
    expect(buildTextMetrics(textStats({ perfectRuns: 4 }), 3).textFlawless).toBe(1)
    const noRun = textStats({ perfectRuns: 0, bestConsecutiveFirstTry: 25 })
    expect(buildTextMetrics(noRun, 3).textFlawless).toBe(0)
  })

  it('makes a one-sentence text flawless after 10 consecutive first-try accepts', () => {
    const nine = textStats({ bestConsecutiveFirstTry: 9, perfectRuns: 9 })
    expect(buildTextMetrics(nine, 1).textFlawless).toBe(0)
    expect(buildTextMetrics(textStats({ bestConsecutiveFirstTry: 10 }), 1).textFlawless).toBe(1)
  })
})
