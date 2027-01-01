import { ownWordsSentence, isOwnWords } from '@/domain/text/ownWords'
import { addDays, diffDays } from '@/domain/time/dayKey'
import type { DayKey, Lang } from '@/domain/types'

/*
 * A prayer experiment (DECISIONS #188): one prayer or novena said every day of a fixed calendar period, closed by a
 * moment for one's own request, with a note per day. The period is calendar time: a missed day stays a gap and the
 * last day does not move. Pure module.
 */

export const EXPERIMENT_PRESETS = [7, 15, 30, 60, 90] as const
export const EXPERIMENT_DAYS = { min: 1, max: 365 } as const
export const NOTE_MAX = 2000
export const INTENTION_MAX = 200
/** Rounds of a novena offered as lengths. */
const ROUNDS = [1, 3, 6, 10] as const

export type ExperimentPrayer = { kind: 'text'; textId: string } | { kind: 'novena'; novenaId: string }

export interface Experiment {
  id: string
  lang: Lang
  /** The prayer's title when the experiment began: shown even when the prayer is gone. */
  title: string
  /** What is asked of God, in a line (the title of the gallery's intention when there is one); may be empty. */
  intention: string
  /** The intention of the dream gallery this experiment prays for (DECISIONS #189): its words and photographs. */
  intentionId?: string
  prayer: ExperimentPrayer
  startDay: DayKey
  days: number
  /** Days on which the prayer was gone through to the end, in order. */
  prayed: DayKey[]
  notes: Record<DayKey, string>
  /** Set when it was ended early: the last day that counts. */
  stoppedDay?: DayKey
  createdAt: number
  updatedAt: number
}

export type ExperimentState = 'active' | 'finished' | 'stopped'

export interface ExperimentStanding {
  state: ExperimentState
  /** Today's day of the period, 1-based (the last day once it is over, the stop day once stopped). */
  day: number
  prayedToday: boolean
  prayed: number
  /** Past days of the period that were not prayed (today is never missed yet). */
  missed: number
  /** Days after today. */
  left: number
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export function clampDays(days: number): number {
  return Number.isFinite(days) ? clamp(Math.round(days), EXPERIMENT_DAYS.min, EXPERIMENT_DAYS.max) : EXPERIMENT_DAYS.min
}

/** The lengths offered: the presets, or whole rounds of a novena of `novenaLength` days. */
export function presetsFor(novenaLength?: number): number[] {
  if (novenaLength === undefined) return [...EXPERIMENT_PRESETS]
  return ROUNDS.map((rounds) => rounds * novenaLength).filter((days) => days <= EXPERIMENT_DAYS.max)
}

export const lastDay = (e: Pick<Experiment, 'startDay' | 'days'>): DayKey => addDays(e.startDay, e.days - 1)

export function experimentStanding(e: Experiment, today: DayKey): ExperimentStanding {
  const elapsed = diffDays(today, e.startDay) + 1
  const state: ExperimentState = e.stoppedDay !== undefined ? 'stopped' : elapsed > e.days ? 'finished' : 'active'
  // The day that closes the count: the stop day, or today.
  const until = e.stoppedDay ?? today
  const untilNumber = diffDays(until, e.startDay) + 1
  const day = clamp(untilNumber, 1, e.days)
  const last = e.prayed.at(-1)
  // `>`: the clock was set back; the day is still prayed.
  const prayedToday = state === 'active' && last !== undefined && last >= today
  // Days wholly behind: all of them once over, else those before `until` (the day it was stopped on is not a missed one).
  const behind = state === 'finished' ? e.days : clamp(untilNumber - 1, 0, e.days)
  const prayedBehind = state === 'finished' ? e.prayed.length : e.prayed.filter((key) => key < until).length
  return {
    state,
    day,
    prayedToday,
    prayed: e.prayed.length,
    missed: Math.max(0, behind - prayedBehind),
    left: state === 'active' ? e.days - day : 0,
  }
}

/** The experiment after today was prayed; the same object when that changes nothing. */
export function withDayPrayed(e: Experiment, today: DayKey, now: number): Experiment {
  const standing = experimentStanding(e, today)
  if (standing.state !== 'active' || standing.prayedToday || today < e.startDay) return e
  return { ...e, prayed: [...e.prayed, today], updatedAt: now }
}

/** The novena's day to pray: the rounds follow the prayers said; today's again once it is prayed. */
export function novenaDayOf(e: Experiment, novenaLength: number, today: DayKey): number {
  const said = e.prayed.length - (experimentStanding(e, today).prayedToday ? 1 : 0)
  return (said % novenaLength) + 1
}

/** An ordinary prayer is followed by a moment for the request, unless it holds a moment of its own. */
export const needsRequestStep = (prayer: ExperimentPrayer, sentences: readonly string[]): boolean =>
  prayer.kind === 'text' && !sentences.some(isOwnWords)

/** The closing moment's sentence: the intention (brackets would break the shape), or `fallback` when there is none. */
export function requestSentence(intention: string, fallback: string): string {
  const clean = intention.replace(/[[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, INTENTION_MAX)
  return ownWordsSentence(clean || fallback)
}

/** The experiment with `day`'s note set; the same object for a day outside the period or ahead. */
export function withNote(e: Experiment, day: DayKey, text: string, today: DayKey, now: number): Experiment {
  const end = lastDay(e)
  if (day < e.startDay || day > end || day > today) return e
  const note = text.trim().slice(0, NOTE_MAX)
  const notes = { ...e.notes }
  if (note) notes[day] = note
  else delete notes[day]
  return { ...e, notes, updatedAt: now }
}

export type DayMark = 'prayed' | 'missed' | 'today' | 'ahead'

/** Every day of the period, in order. */
export function dayGrid(e: Experiment, today: DayKey): DayMark[] {
  const prayed = new Set(e.prayed)
  const until = e.stoppedDay ?? today
  return Array.from({ length: e.days }, (_, index) => {
    const key = addDays(e.startDay, index)
    if (prayed.has(key)) return 'prayed'
    if (e.stoppedDay === undefined && key === today) return 'today'
    return key < until ? 'missed' : 'ahead'
  })
}

export interface JournalDay {
  day: DayKey
  number: number
  prayed: boolean
  note: string
}

/** The days from the first to today (or the last), newest first: the journal. */
export function journal(e: Experiment, today: DayKey): JournalDay[] {
  const end = today < lastDay(e) ? today : lastDay(e)
  const count = diffDays(end, e.startDay) + 1
  if (count <= 0) return []
  const prayed = new Set(e.prayed)
  return Array.from({ length: count }, (_, index) => {
    const number = count - index
    const day = addDays(e.startDay, number - 1)
    return { day, number, prayed: prayed.has(day), note: e.notes[day] ?? '' }
  })
}
