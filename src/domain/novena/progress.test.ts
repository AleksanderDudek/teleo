import { describe, expect, it } from 'vitest'
import { daySentences, novenaMetrics, novenaStanding, novenaState, textIndexOf, withDayPrayed, type NovenaProgress } from './progress'
import type { NovenaFile } from './types'

const pray = (row: NovenaProgress | undefined, day: number, today: string, total = 9) =>
  withDayPrayed(row, { novenaId: 'st-jude', day, total, today, now: 1 })

describe('a novena, day by day (DECISIONS #182)', () => {
  it('counts one day per calendar day', () => {
    const first = pray(undefined, 1, '2026-12-26')
    expect(first).toMatchObject({ days: ['2026-12-26'], rounds: 0, prayed: 1 })
    expect(novenaStanding(first, 9, '2026-12-26')).toEqual({ day: 1, done: 1, today: true, finished: false, missed: 0 })
    expect(pray(first, 1, '2026-12-26')).toBe(first)
    expect(novenaStanding(first, 9, '2026-12-27')).toEqual({ day: 2, done: 1, today: false, finished: false, missed: 0 })
  })

  it('forgives missed days and goes on with the next one', () => {
    const row = pray(undefined, 1, '2026-12-01')
    expect(novenaStanding(row, 9, '2026-12-05')).toMatchObject({ day: 2, missed: 3 })
    expect(pray(row, 2, '2026-12-05')?.days).toEqual(['2026-12-01', '2026-12-05'])
  })

  it('does not count the words of another day', () => {
    const row = pray(undefined, 1, '2026-12-01')
    expect(pray(row, 1, '2026-12-02')).toBe(row)
  })

  it('counts the round on the last day and can begin again the next day', () => {
    let row: NovenaProgress | undefined
    for (let day = 1; day <= 3; day++) row = pray(row, day, `2026-12-0${day}`, 3)
    expect(row).toMatchObject({ rounds: 1, prayed: 3 })
    expect(novenaStanding(row, 3, '2026-12-03')).toMatchObject({ day: 3, done: 3, today: true, finished: true })
    expect(novenaStanding(row, 3, '2026-12-04')).toMatchObject({ day: 1, done: 0 })
    expect(pray(row, 1, '2026-12-04', 3)).toMatchObject({ days: ['2026-12-04'], rounds: 1, prayed: 4 })
  })

  it('rests after two weeks away', () => {
    const row = { days: ['2026-12-01'] }
    expect(novenaState(row, 9, '2026-12-10')).toBe('active')
    expect(novenaState(row, 9, '2026-12-17')).toBe('resting')
    expect(novenaState({ days: [] }, 9, '2026-12-17')).toBe('idle')
    expect(novenaState(row, 1, '2026-12-01')).toBe('idle')
  })

  it('finds a day’s words in the speaker’s form', () => {
    const file: NovenaFile = { id: 'x', lang: 'pl', title: 'X', days: [0, 1, 0], texts: [{ sentences: ['A.'] }, { sentences: [{ m: 'Byłem.', f: 'Byłam.', n: 'Byłem.' }] }] }
    expect(daySentences(file, 2, 'f')).toEqual(['Byłam.'])
    expect(daySentences(file, 3, 'f')).toEqual(['A.'])
    expect(() => textIndexOf(file, 4)).toThrow(RangeError)
    expect(() => textIndexOf({ days: 9 }, 10)).toThrow(RangeError)
    expect(textIndexOf({ days: 9 }, 9)).toBe(0)
  })

  it('sums days and rounds for the achievements', () => {
    expect(novenaMetrics([{ rounds: 1, prayed: 12 }, { rounds: 0, prayed: 2 }])).toEqual({ days: 14, finished: 1 })
  })
})
