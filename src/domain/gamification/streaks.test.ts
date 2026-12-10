import { describe, expect, it } from 'vitest'
import { addDays } from '@/domain/time/dayKey'
import type { DayKey } from '@/domain/types'
import {
  computeStreak,
  type DayMark,
  FREEZE_EVERY,
  freezeAward,
  isComeback,
  MAX_FREEZES,
  nextDayRepetitions,
  nextTextDayStreak,
  reconcileFreezes,
  weeklyRhythmBest,
} from './streaks'

const START = '2026-09-01'

/** Day marks from `start`, one character per day: A = active, F = frozen, anything else = idle. */
function marks(pattern: string, start: DayKey = START): Map<DayKey, DayMark> {
  const days = new Map<DayKey, DayMark>()
  for (const [i, char] of [...pattern].entries()) {
    if (char === 'A' || char === 'F') {
      days.set(addDays(start, i), { active: char === 'A', frozen: char === 'F' })
    }
  }
  return days
}

/** Day `i` of a pattern. */
const day = (i: number) => addDays(START, i)

/** The last character of the pattern is today. */
const today = (pattern: string) => day(pattern.length - 1)

const streakOf = (pattern: string) => computeStreak(marks(pattern), today(pattern))

describe('computeStreak', () => {
  it('counts consecutive active days ending today', () => {
    expect(streakOf('AAA')).toEqual({ current: 3, best: 3, todayActive: true, atRisk: false })
  })

  it('keeps a chain that ended yesterday, at risk until today is active', () => {
    expect(streakOf('AAA.')).toEqual({ current: 3, best: 3, todayActive: false, atRisk: true })
  })

  it('drops to 0 after two idle days without a freeze', () => {
    expect(streakOf('AAA..')).toEqual({ current: 0, best: 3, todayActive: false, atRisk: false })
    expect(streakOf('AAA..A')).toMatchObject({ current: 1, best: 3 })
  })

  it('lets a frozen day bridge the chain without counting it', () => {
    expect(streakOf('AFA')).toEqual({ current: 2, best: 2, todayActive: true, atRisk: false })
  })

  it('keeps a chain whose last covered day (yesterday) is frozen', () => {
    expect(streakOf('AF.')).toEqual({ current: 1, best: 1, todayActive: false, atRisk: true })
  })

  it('is 0 when the chain holds only frozen days', () => {
    expect(streakOf('FF')).toEqual({ current: 0, best: 0, todayActive: false, atRisk: false })
    expect(streakOf('FF.')).toMatchObject({ current: 0, atRisk: false })
  })

  it('reports the best chain across the whole history', () => {
    expect(streakOf('AAAAA..AA')).toMatchObject({ current: 2, best: 5 })
    expect(streakOf('AA..AFAA')).toMatchObject({ current: 3, best: 3 })
  })

  it('ignores days after today', () => {
    expect(computeStreak(marks('AAAAA'), day(1))).toEqual({
      current: 2,
      best: 2,
      todayActive: true,
      atRisk: false,
    })
  })

  it('is empty without any history', () => {
    expect(computeStreak(new Map(), START)).toEqual({
      current: 0,
      best: 0,
      todayActive: false,
      atRisk: false,
    })
  })

  it('is not affected by daylight-saving changes', () => {
    // The test time zone (Europe/Warsaw) springs forward on 2026-03-29, falls back on 2026-10-25.
    expect(computeStreak(marks('AAA', '2026-03-28'), '2026-03-30').current).toBe(3)
    expect(computeStreak(marks('AAA', '2026-10-24'), '2026-10-26').current).toBe(3)
    expect(reconcileFreezes(marks('A', '2026-03-28'), '2026-03-30', 1)).toEqual({
      frozenDays: ['2026-03-29'],
      freezesLeft: 0,
    })
  })

  it('follows the calendar across month and year boundaries', () => {
    expect(computeStreak(marks('AAAA', '2026-12-30'), '2027-01-02').current).toBe(4)
    expect(computeStreak(marks('AAA', '2026-02-27'), '2026-03-01').current).toBe(3)
  })

  it('does not depend on the insertion order of the map', () => {
    const reversed = new Map([...marks('AA.AFA')].reverse())
    expect(computeStreak(reversed, day(5))).toEqual(streakOf('AA.AFA'))
  })
})

describe('reconcileFreezes', () => {
  const reconcile = (pattern: string, freezes: number) =>
    reconcileFreezes(marks(pattern), today(pattern), freezes)
  const nothing = (freezes: number) => ({ frozenDays: [], freezesLeft: freezes })

  it('bridges a single missed day with one freeze', () => {
    expect(reconcile('A..', 1)).toEqual({ frozenDays: [day(1)], freezesLeft: 0 })
  })

  it('bridges two missed days with two freezes, oldest first', () => {
    expect(reconcile('A...', 2)).toEqual({ frozenDays: [day(1), day(2)], freezesLeft: 0 })
  })

  it('keeps unused freezes', () => {
    expect(reconcile('A..', 2)).toEqual({ frozenDays: [day(1)], freezesLeft: 1 })
  })

  it('consumes nothing when the freezes cannot cover the whole gap', () => {
    expect(reconcile('A....', 2)).toEqual(nothing(2))
    expect(reconcile('A..', 0)).toEqual(nothing(0))
  })

  it('does nothing without a gap', () => {
    expect(reconcile('AA', 2)).toEqual(nothing(2))
    expect(reconcile('A.', 2)).toEqual(nothing(2))
  })

  it('does nothing when there was never an active day', () => {
    expect(reconcile('', 2)).toEqual(nothing(2))
    expect(reconcile('....', 2)).toEqual(nothing(2))
  })

  it('does nothing when the chain before the gap holds only frozen days', () => {
    expect(reconcile('FF..', 2)).toEqual(nothing(2))
  })

  it('extends a chain that already ends with a frozen day', () => {
    expect(reconcile('AF..', 1)).toEqual({ frozenDays: [day(2)], freezesLeft: 0 })
  })

  it('bridges the gap even when today is already active', () => {
    expect(reconcile('A.A', 1)).toEqual({ frozenDays: [day(1)], freezesLeft: 0 })
  })

  it('is idempotent once the frozen days are stored', () => {
    const days = marks('AA...')
    const first = reconcileFreezes(days, day(4), 2)
    expect(first.frozenDays).toEqual([day(2), day(3)])
    for (const frozen of first.frozenDays) days.set(frozen, { active: false, frozen: true })
    expect(reconcileFreezes(days, day(4), first.freezesLeft)).toEqual(nothing(0))
    expect(computeStreak(days, day(4))).toMatchObject({ current: 2, atRisk: true })
  })
})

describe('freezeAward', () => {
  it('earns a freeze every 7 streak days and never stores more than 2', () => {
    let available = 0
    let lastAwardStreak = 0
    let mostStored = 0
    const awardedAt: number[] = []
    for (let streak = 1; streak <= 4 * FREEZE_EVERY; streak++) {
      // Before day 22 a freeze bridged a missed day; the chain and its streak go on.
      if (streak === 22) available -= 1
      // Two accepted attempts a day, each followed by a call.
      for (let attempt = 0; attempt < 2; attempt++) {
        const result = freezeAward(streak, lastAwardStreak, available)
        lastAwardStreak = result.lastAwardStreak
        available += result.award
        mostStored = Math.max(mostStored, available)
        if (result.award > 0) awardedAt.push(streak)
      }
    }
    expect(awardedAt).toEqual([7, 14, 28]) // none at 21: the store was full
    expect(mostStored).toBe(MAX_FREEZES)
    expect(available).toBe(MAX_FREEZES)
  })

  it('awards a freeze when the streak reaches 7', () => {
    expect(freezeAward(7, 0, 0)).toEqual({ award: 1, lastAwardStreak: 7 })
  })

  it('awards only once when called again with the same streak in one chain', () => {
    const first = freezeAward(7, 0, 0)
    const second = freezeAward(7, first.lastAwardStreak, 1)
    expect([first, second]).toEqual([
      { award: 1, lastAwardStreak: 7 },
      { award: 0, lastAwardStreak: 7 },
    ])
  })

  it('awards a second freeze at 14', () => {
    expect(freezeAward(14, 7, 1)).toEqual({ award: 1, lastAwardStreak: 14 })
  })

  it('awards nothing with 2 freezes in store but still marks the milestone', () => {
    expect(freezeAward(21, 14, 2)).toEqual({ award: 0, lastAwardStreak: 21 })
    expect(freezeAward(7, 21, 2)).toEqual({ award: 0, lastAwardStreak: 7 })
  })

  it('awards again when a new chain reaches 7 after a longer one', () => {
    expect(freezeAward(7, 21, 0)).toEqual({ award: 1, lastAwardStreak: 7 })
  })

  it('lets a restarted chain earn a freeze at the same milestone again', () => {
    const atSeven = freezeAward(7, 0, 0)
    expect(atSeven).toEqual({ award: 1, lastAwardStreak: 7 })
    const restarted = freezeAward(1, atSeven.lastAwardStreak, 1)
    expect(restarted).toEqual({ award: 0, lastAwardStreak: 0 })
    expect(freezeAward(7, restarted.lastAwardStreak, 1)).toEqual({ award: 1, lastAwardStreak: 7 })
  })

  it('forgets the last milestone as soon as the streak drops below it', () => {
    expect(freezeAward(5, 14, 2)).toEqual({ award: 0, lastAwardStreak: 0 })
    expect(freezeAward(0, 7, 0)).toEqual({ award: 0, lastAwardStreak: 0 })
  })

  it('keeps the last milestone for other values within the same chain', () => {
    expect(freezeAward(8, 7, 1)).toEqual({ award: 0, lastAwardStreak: 7 })
    expect(freezeAward(6, 0, 0)).toEqual({ award: 0, lastAwardStreak: 0 })
  })
})

describe('isComeback', () => {
  it('is a comeback after at least 3 full idle days', () => {
    expect(isComeback('2026-09-21', '2026-09-25')).toBe(true)
    expect(isComeback('2026-08-31', '2026-09-25')).toBe(true)
  })

  it('is not a comeback after a shorter break', () => {
    expect(isComeback('2026-09-22', '2026-09-25')).toBe(false)
    expect(isComeback('2026-09-24', '2026-09-25')).toBe(false)
  })

  it('is not a comeback for the very first activity', () => {
    expect(isComeback(undefined, '2026-09-25')).toBe(false)
  })
})

describe('weeklyRhythmBest', () => {
  /** `activeDays[i]` active days, counted from Monday, in the i-th week after `monday`. */
  function weeks(monday: DayKey, ...activeDays: number[]): Map<DayKey, DayMark> {
    const days = new Map<DayKey, DayMark>()
    for (const [week, count] of activeDays.entries()) {
      for (let d = 0; d < count; d++) {
        days.set(addDays(monday, week * 7 + d), { active: true, frozen: false })
      }
    }
    return days
  }
  const MONDAY = '2026-08-31'

  it('counts consecutive ISO weeks with at least 5 active days', () => {
    expect(weeklyRhythmBest(weeks(MONDAY, 5, 5, 5, 5))).toBe(4)
    expect(weeklyRhythmBest(weeks(MONDAY, 7, 7))).toBe(2)
  })

  it('breaks the run on a week with only 4 active days', () => {
    expect(weeklyRhythmBest(weeks(MONDAY, 5, 5, 4, 5, 5, 5))).toBe(3)
    expect(weeklyRhythmBest(weeks(MONDAY, 5, 0, 5))).toBe(1)
  })

  it('is 0 without a qualifying week', () => {
    expect(weeklyRhythmBest(new Map())).toBe(0)
    expect(weeklyRhythmBest(weeks(MONDAY, 4, 4, 4))).toBe(0)
  })

  it('does not count frozen days as active', () => {
    const days = weeks(MONDAY, 4)
    for (let d = 4; d < 7; d++) days.set(addDays(MONDAY, d), { active: false, frozen: true })
    expect(weeklyRhythmBest(days)).toBe(0)
  })

  it('buckets days into Monday–Sunday weeks', () => {
    expect(weeklyRhythmBest(marks('AAAAA', '2026-09-02'))).toBe(1) // Wednesday → Sunday
    expect(weeklyRhythmBest(marks('AAAAA', '2026-09-04'))).toBe(0) // Friday → Tuesday
  })

  it('continues across the 53-week ISO year 2026 into 2027', () => {
    // 2026-W52, 2026-W53, 2027-W01, 2027-W02
    expect(weeklyRhythmBest(weeks('2026-12-21', 5, 5, 5, 5))).toBe(4)
    // 2026-W52 and 2027-W01 are not adjacent: 2026-W53 lies between them
    expect(weeklyRhythmBest(weeks('2026-12-21', 5, 3, 5))).toBe(1)
  })
})

describe('nextTextDayStreak', () => {
  it('starts at 1 the first time a text is said', () => {
    expect(nextTextDayStreak({ current: 0, best: 0 }, '2026-09-25')).toEqual({
      current: 1,
      best: 1,
      lastDayKey: '2026-09-25',
    })
  })

  it('grows by one on the next day and raises the best', () => {
    const prev = { current: 3, best: 5, lastDayKey: '2026-09-24' }
    expect(nextTextDayStreak(prev, '2026-09-25')).toEqual({
      current: 4,
      best: 5,
      lastDayKey: '2026-09-25',
    })
    expect(nextTextDayStreak({ ...prev, current: 5 }, '2026-09-25')).toMatchObject({
      current: 6,
      best: 6,
    })
  })

  it('stays unchanged when said again the same day', () => {
    const prev = { current: 3, best: 5, lastDayKey: '2026-09-25' }
    expect(nextTextDayStreak(prev, '2026-09-25')).toEqual(prev)
  })

  it('restarts at 1 after a missed day, keeping the best', () => {
    const prev = { current: 9, best: 9, lastDayKey: '2026-09-23' }
    expect(nextTextDayStreak(prev, '2026-09-25')).toEqual({
      current: 1,
      best: 9,
      lastDayKey: '2026-09-25',
    })
  })

  it('continues across a year boundary', () => {
    const prev = { current: 2, best: 2, lastDayKey: '2026-12-31' }
    expect(nextTextDayStreak(prev, '2027-01-01')).toMatchObject({ current: 3, best: 3 })
  })

  it('stays unchanged when today lies before the last day (day start or time zone changed)', () => {
    const prev = { current: 4, best: 6, lastDayKey: '2026-09-25' }
    expect(nextTextDayStreak(prev, '2026-09-24')).toEqual(prev)
    expect(nextTextDayStreak(prev, '2026-08-01')).toEqual(prev)
  })
})

describe('nextDayRepetitions', () => {
  it('starts at 1 on a text never said', () => {
    expect(nextDayRepetitions({}, '2026-09-25')).toEqual({ dayRepetitions: 1, bestDayRepetitions: 1 })
  })

  it('counts on within the same day and raises the best', () => {
    const prev = { dayRepetitions: 4, bestDayRepetitions: 4, lastDayKey: '2026-09-25' }
    expect(nextDayRepetitions(prev, '2026-09-25')).toEqual({ dayRepetitions: 5, bestDayRepetitions: 5 })
  })

  it('starts again at 1 on another day and keeps the best', () => {
    const prev = { dayRepetitions: 9, bestDayRepetitions: 12, lastDayKey: '2026-09-24' }
    expect(nextDayRepetitions(prev, '2026-09-25')).toEqual({ dayRepetitions: 1, bestDayRepetitions: 12 })
  })

  it('keeps counting when today lies before the last day (day start or time zone changed)', () => {
    const prev = { dayRepetitions: 4, bestDayRepetitions: 4, lastDayKey: '2026-03-11' }
    expect(nextDayRepetitions(prev, '2026-03-10')).toEqual({ dayRepetitions: 5, bestDayRepetitions: 5 })
  })

  it('counts a row written before the counter existed from 0', () => {
    expect(nextDayRepetitions({ lastDayKey: '2026-09-25' }, '2026-09-25')).toEqual({ dayRepetitions: 1, bestDayRepetitions: 1 })
  })
})
