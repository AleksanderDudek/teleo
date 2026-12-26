import { describe, expect, it } from 'vitest'
import { clockLabel, DEFAULT_OWN_WORDS, elapsedMs, holdClock, momentState, newClock, runClock } from './ownWordsTimer'

describe('the time for own words (DECISIONS #181)', () => {
  it('opens the button after 30 seconds and goes on after 600', () => {
    expect(momentState(0, DEFAULT_OWN_WORDS)).toEqual({ canFinish: false, untilFinish: 30, over: false })
    expect(momentState(29, DEFAULT_OWN_WORDS)).toEqual({ canFinish: false, untilFinish: 1, over: false })
    expect(momentState(30, DEFAULT_OWN_WORDS)).toEqual({ canFinish: true, untilFinish: 0, over: false })
    expect(momentState(599, DEFAULT_OWN_WORDS).over).toBe(false)
    expect(momentState(600, DEFAULT_OWN_WORDS).over).toBe(true)
  })

  it('needs no wait with a minimum of 0, and never waits past the maximum', () => {
    expect(momentState(0, { minSeconds: 0, maxSeconds: 120 }).canFinish).toBe(true)
    expect(momentState(120, { minSeconds: 900, maxSeconds: 120 })).toEqual({ canFinish: true, untilFinish: 0, over: true })
  })

  it('counts by the clock and stands still while held', () => {
    let clock = runClock(newClock(), 1_000)
    expect(elapsedMs(clock, 6_000)).toBe(5_000)
    expect(runClock(clock, 4_000)).toBe(clock)
    clock = holdClock(clock, 6_000)
    expect(elapsedMs(clock, 60_000)).toBe(5_000)
    clock = runClock(clock, 60_000)
    expect(elapsedMs(clock, 61_000)).toBe(6_000)
    // A clock set back does not take time away.
    expect(elapsedMs(clock, 10_000)).toBe(5_000)
  })

  it('writes minutes and seconds', () => {
    expect([0, 7.9, 65, 600].map(clockLabel)).toEqual(['0:00', '0:07', '1:05', '10:00'])
  })
})
