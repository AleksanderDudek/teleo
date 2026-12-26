/*
 * The time for one's own words (DECISIONS #181): at least `minSeconds` before the button opens, at most `maxSeconds`
 * before the prayer goes on by itself. Counted from the clock, never from ticks: phones slow a page's timers down.
 * Pure module.
 */

export interface OwnWordsLimits {
  minSeconds: number
  maxSeconds: number
}

export const DEFAULT_OWN_WORDS: OwnWordsLimits = { minSeconds: 30, maxSeconds: 600 }
export const OWN_WORDS_MIN_CHOICES = [0, 15, 30, 60] as const
export const OWN_WORDS_MAX_CHOICES = [120, 300, 600] as const

/** A stopwatch that can wait: time gathered before the last start, and when that was. */
export interface MomentClock {
  gatheredMs: number
  since: number | null
}

export const newClock = (): MomentClock => ({ gatheredMs: 0, since: null })

export const elapsedMs = (clock: MomentClock, now: number): number =>
  clock.gatheredMs + (clock.since === null ? 0 : Math.max(0, now - clock.since))

export const runClock = (clock: MomentClock, now: number): MomentClock => (clock.since === null ? { ...clock, since: now } : clock)

export const holdClock = (clock: MomentClock, now: number): MomentClock => ({ gatheredMs: elapsedMs(clock, now), since: null })

export interface MomentState {
  /** The button is open. */
  canFinish: boolean
  /** Whole seconds until it opens (0 once open). */
  untilFinish: number
  /** The longest time is over: the prayer goes on. */
  over: boolean
}

export function momentState(seconds: number, { minSeconds, maxSeconds }: OwnWordsLimits): MomentState {
  // A stored minimum above the maximum could never be waited out.
  const min = Math.min(minSeconds, maxSeconds)
  return { canFinish: seconds >= min, untilFinish: Math.max(0, Math.ceil(min - seconds)), over: seconds >= maxSeconds }
}

/** `0:07`, `10:00`. */
export function clockLabel(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}
