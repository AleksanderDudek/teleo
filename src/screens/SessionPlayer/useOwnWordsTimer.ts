import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { elapsedMs, holdClock, momentState, newClock, runClock, type MomentClock, type MomentState, type OwnWordsLimits } from '@/domain/session/ownWordsTimer'

const TICK_MS = 250

interface OwnWordsTimerOptions {
  /** The moment being prayed (its place in the plan); null on an ordinary sentence. */
  moment: number | null
  /** Something covers the screen (a celebration, a question): the time waits. */
  held: boolean
  limits: OwnWordsLimits
  /** The longest time is over; called once per moment. */
  onOver: (spentMs: number) => void
}

export interface OwnWordsTimer extends MomentState {
  seconds: number
  /** Milliseconds spent on this moment so far. */
  spent: () => number
}

/** The clock of a moment for one's own words (DECISIONS #181); the rules are in `ownWordsTimer.ts`. */
export function useOwnWordsTimer({ moment, held, limits, onOver }: OwnWordsTimerOptions): OwnWordsTimer {
  const clock = useRef<MomentClock>(newClock())
  const clockOf = useRef<number | null>(null)
  const overFor = useRef<number | null>(null)
  // Kept with its moment: the next moment never shows, even for a frame, the time of the last one.
  const [shown, setShown] = useState<{ moment: number | null; seconds: number }>({ moment: null, seconds: 0 })
  const latest = useRef({ limits, onOver })
  useLayoutEffect(() => {
    latest.current = { limits, onOver }
  })

  useEffect(() => {
    if (moment === null || held) return
    if (clockOf.current !== moment) {
      clockOf.current = moment
      overFor.current = null
      clock.current = newClock()
    }
    clock.current = runClock(clock.current, Date.now())
    const tick = () => {
      const seconds = Math.floor(elapsedMs(clock.current, Date.now()) / 1000)
      setShown((current) => (current.moment === moment && current.seconds === seconds ? current : { moment, seconds }))
      if (overFor.current !== moment && momentState(seconds, latest.current.limits).over) {
        overFor.current = moment
        latest.current.onOver(Math.round(elapsedMs(clock.current, Date.now())))
      }
    }
    const id = window.setInterval(tick, TICK_MS)
    return () => {
      window.clearInterval(id)
      clock.current = holdClock(clock.current, Date.now())
    }
  }, [moment, held])

  const seconds = shown.moment === moment ? shown.seconds : 0
  return { seconds, ...momentState(seconds, limits), spent: () => Math.round(elapsedMs(clock.current, Date.now())) }
}
