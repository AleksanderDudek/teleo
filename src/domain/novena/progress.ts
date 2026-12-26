import { diffDays } from '@/domain/time/dayKey'
import type { DayKey, GrammaticalForm } from '@/domain/types'
import type { NovenaFile } from './types'

/*
 * Praying a novena day by day (DECISIONS #182). One calendar day is one day of the novena; a missed day is forgiven and
 * the next one follows; after the last day the round is counted and the novena can begin again. Pure module.
 */

export interface NovenaProgress {
  novenaId: string
  /** The days prayed in this round, in order; empty when it was set aside. */
  days: DayKey[]
  /** Rounds prayed to the end. */
  rounds: number
  /** Days prayed in all rounds. */
  prayed: number
  updatedAt: number
}

export interface NovenaStanding {
  /** The day to pray now, 1-based: today's again when it is already prayed. */
  day: number
  /** Days prayed in this round (0 once a finished round lies behind and a new one waits). */
  done: number
  /** Today's day is prayed. */
  today: boolean
  /** The round ended today. */
  finished: boolean
  /** Whole days missed since the last one prayed. */
  missed: number
}

const NEW: NovenaStanding = { day: 1, done: 0, today: false, finished: false, missed: 0 }

export function novenaStanding(row: Pick<NovenaProgress, 'days'> | undefined, total: number, today: DayKey): NovenaStanding {
  const last = row?.days.at(-1)
  if (!row || last === undefined) return NEW
  const done = Math.min(row.days.length, total)
  // `>`: the clock was set back; the day is still prayed.
  if (last >= today) return { day: done, done, today: true, finished: done >= total, missed: 0 }
  if (done >= total) return NEW
  return { day: done + 1, done, today: false, finished: false, missed: diffDays(today, last) - 1 }
}

/** The row after `day` was prayed today; the same row when that changes nothing (prayed already, or an old day's words). */
export function withDayPrayed(
  row: NovenaProgress | undefined,
  input: { novenaId: string; day: number; total: number; today: DayKey; now: number },
): NovenaProgress | undefined {
  const { novenaId, day, total, today, now } = input
  const standing = novenaStanding(row, total, today)
  if (standing.today || standing.day !== day) return row
  const days = [...(standing.done === 0 ? [] : (row?.days ?? [])), today]
  return { novenaId, days, rounds: (row?.rounds ?? 0) + (days.length >= total ? 1 : 0), prayed: (row?.prayed ?? 0) + 1, updatedAt: now }
}

/** A round left this long is no longer offered on Today (it waits on the novenas' own screen). */
export const RESTING_AFTER_DAYS = 14

export type NovenaState = 'active' | 'resting' | 'idle'

/** `active`: under way; `resting`: begun, left for over two weeks; `idle`: nothing under way. */
export function novenaState(row: Pick<NovenaProgress, 'days'>, total: number, today: DayKey): NovenaState {
  const standing = novenaStanding(row, total, today)
  if (standing.done === 0 || standing.finished) return 'idle'
  return standing.missed > RESTING_AFTER_DAYS ? 'resting' : 'active'
}

export const novenaDays = (file: Pick<NovenaFile, 'days'>): number => (typeof file.days === 'number' ? file.days : file.days.length)

/** Which of the file's texts a day has. */
export function textIndexOf(file: Pick<NovenaFile, 'days'>, day: number): number {
  const index = typeof file.days === 'number' ? (day >= 1 && day <= file.days ? 0 : undefined) : file.days[day - 1]
  if (index === undefined) throw new RangeError(`No day ${day}`)
  return index
}

/** A day's sentences in the speaker's grammatical form. */
export const daySentences = (file: NovenaFile, day: number, form: GrammaticalForm): string[] =>
  (file.texts[textIndexOf(file, day)]?.sentences ?? []).map((sentence) => (typeof sentence === 'string' ? sentence : sentence[form]))

/** The novena achievements' metrics. */
export const novenaMetrics = (rows: ReadonlyArray<Pick<NovenaProgress, 'rounds' | 'prayed'>>): { days: number; finished: number } => ({
  days: rows.reduce((sum, row) => sum + row.prayed, 0),
  finished: rows.reduce((sum, row) => sum + row.rounds, 0),
})
