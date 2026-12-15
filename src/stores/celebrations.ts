import { create } from 'zustand'
import type { Celebration, CelebrationQueue } from '@/domain/feedback/celebration'
import { useSettingsStore } from './settings'

export interface CelebrationsState {
  /** Pop-ups waiting or on screen, in order. */
  queue: Celebration[]
  /** Unlocked with them but not shown one by one. */
  more: number
}

/**
 * Achievement pop-ups away from the session player (DECISIONS #167): what a finished session, a new own prayer or
 * any other event unlocked, shown by `CelebrationHost` over whatever screen is open. The player shows its own, as it
 * has to pause the microphone for them.
 */
export const useCelebrationStore = create<CelebrationsState>(() => ({ queue: [], more: 0 }))

/** Queues the pop-ups of one event, unless they are switched off in Settings. */
export function celebrate(batch: CelebrationQueue): void {
  if (batch.items.length === 0 || !useSettingsStore.getState().app.celebrations) return
  useCelebrationStore.setState((state) => ({ queue: [...state.queue, ...batch.items], more: state.more + batch.more }))
}

export function clearCelebrations(): void {
  useCelebrationStore.setState({ queue: [], more: 0 })
}
