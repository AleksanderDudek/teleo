import { addDays, diffDays, formatDayKey, isoWeekday } from '@/domain/time/dayKey'
import type { DayKey } from '@/domain/types'
import type { NovenaEntry, NovenaStart } from './types'

/* When novenas begin (DECISIONS #182). Pure module: dates are computed, nothing is looked up. */

/** Easter Sunday of the Gregorian calendar (the anonymous algorithm). */
export function easterSunday(year: number): DayKey {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  return formatDayKey(year, Math.floor(n / 31), (n % 31) + 1)
}

/** The first Sunday of Advent: the fourth Sunday before Christmas Day. */
export function adventSunday(year: number): DayKey {
  const christmas = formatDayKey(year, 12, 25)
  return addDays(christmas, -21 - isoWeekday(christmas))
}

function startInYear(start: NovenaStart, year: number): DayKey {
  if (typeof start === 'string') return `${String(year).padStart(4, '0')}-${start}`
  const [anchor, days] = start
  return addDays(anchor === 'easter' ? easterSunday(year) : adventSunday(year), days)
}

/** The next day a novena begins, today included. */
export function nextStart(start: NovenaStart, today: DayKey): DayKey {
  const year = Number(today.slice(0, 4))
  const now = startInYear(start, year)
  return now >= today ? now : startInYear(start, year + 1)
}

export interface UpcomingNovena {
  entry: NovenaEntry
  startsOn: DayKey
  /** 0 = today. */
  inDays: number
}

/** The novenas that begin within `days` from today, soonest first. */
export function upcomingNovenas(entries: readonly NovenaEntry[], today: DayKey, days = 14): UpcomingNovena[] {
  return entries
    .flatMap((entry): UpcomingNovena[] => {
      if (!entry.start) return []
      const startsOn = nextStart(entry.start, today)
      const inDays = diffDays(startsOn, today)
      return inDays <= days ? [{ entry, startsOn, inDays }] : []
    })
    .sort((a, b) => a.inDays - b.inDays || a.entry.title.localeCompare(b.entry.title))
}
