import type { ChimeNote } from './chime'

/** The day's music, by file name in `public/sounds/` (built by `npm run sounds`, DECISIONS #159). */
export const FANFARE_TUNES = ['hallelujah-opening', 'gospel-get-on-board', 'hallelujah-finale', 'gospel-finale'] as const
/** The "heavenly transition" that opens the fanfare. */
export const FANFARE_TRANSITIONS = ['harp-gliss-c', 'harp-gliss-ab'] as const
export type FanfareTune = (typeof FANFARE_TUNES)[number]
export type FanfareTransition = (typeof FANFARE_TRANSITIONS)[number]

/** Lines under the title: i18n `fanfare.quips.1` … `fanfare.quips.10`. */
export const FANFARE_QUIPS = 10

/** Seconds. */
export const FANFARE_TIMING = {
  /** The synthesized brass call starts over the harp. */
  brassAt: 0.9,
  /** The day's music starts as the brass chord fades. */
  tuneAt: 2.4,
  /** Without music, the overlay stays this long. */
  silentSeconds: 4,
  /** The overlay closes this long after the music ends. */
  lingerSeconds: 1,
  /** Closing early fades the sound out over this time. */
  fadeSeconds: 0.3,
} as const

export interface FanfarePlan {
  tune: FanfareTune
  transition: FanfareTransition
  /** 1 … FANFARE_QUIPS */
  quip: number
}

/**
 * What today's fanfare plays. `goalDays` counts the days with the goal met, today included (1 = the first ever),
 * so every day brings the next clip — hallelujah and gospel in turn — with no state stored.
 */
export function fanfarePlan(goalDays: number): FanfarePlan {
  const day = Number.isFinite(goalDays) ? Math.max(0, Math.trunc(goalDays) - 1) : 0
  return {
    tune: FANFARE_TUNES[day % FANFARE_TUNES.length]!,
    transition: FANFARE_TRANSITIONS[day % FANFARE_TRANSITIONS.length]!,
    quip: (day % FANFARE_QUIPS) + 1,
  }
}

const note = (frequency: number, delay: number, duration: number, gain: number): ChimeNote => ({ frequency, delay, duration, gain })

/** The brass call over the harp: G–G–G, then a held C major chord (ta-ta-ta-taaa). Delays from `brassAt`. */
export function fanfareNotes(): ChimeNote[] {
  const G4 = 392
  const C5 = 523.25
  const E5 = 659.25
  const G5 = 783.99
  return [
    note(G4, 0, 0.16, 0.1),
    note(G4, 0.18, 0.16, 0.1),
    note(G4, 0.36, 0.16, 0.1),
    note(C5, 0.54, 1.1, 0.12),
    note(E5, 0.54, 1.1, 0.07),
    note(G5, 0.54, 1.1, 0.05),
  ]
}
