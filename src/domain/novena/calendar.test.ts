import { describe, expect, it } from 'vitest'
import { adventSunday, easterSunday, nextStart, upcomingNovenas } from './calendar'

describe('when novenas begin (DECISIONS #182)', () => {
  it('knows Easter and Advent', () => {
    expect([2024, 2025, 2026, 2027, 2038].map(easterSunday)).toEqual(['2024-03-31', '2025-04-20', '2026-04-05', '2027-03-28', '2038-04-25'])
    // Christmas on a Sunday (2022) and on a Monday (2023): the latest and the earliest fourth Sunday before it.
    expect([2022, 2023, 2025, 2026].map(adventSunday)).toEqual(['2022-11-27', '2023-12-03', '2025-11-30', '2026-11-29'])
  })

  it('finds the next beginning, today included, over the turn of the year', () => {
    expect(nextStart('12-26', '2026-12-26')).toBe('2026-12-26')
    expect(nextStart('01-02', '2026-12-26')).toBe('2027-01-02')
    expect(nextStart(['easter', -2], '2026-12-26')).toBe('2027-03-26')
    expect(nextStart(['advent', -16], '2026-11-01')).toBe('2026-11-13')
  })

  it('lists what begins within two weeks, soonest first', () => {
    const entry = (id: string, start?: string) => ({ id, title: id, days: 9, words: 100, ...(start ? { start } : {}) })
    const list = upcomingNovenas([entry('b', '01-09'), entry('a', '12-26'), entry('late', '01-10'), entry('any')], '2026-12-26')
    expect(list.map(({ entry: { id }, inDays }) => [id, inDays])).toEqual([['a', 0], ['b', 14]])
  })
})
