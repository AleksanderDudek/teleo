import { afterEach, describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '@/db/defaults'
import type { Celebration } from '@/domain/feedback/celebration'
import { celebrate, clearCelebrations, useCelebrationStore } from './celebrations'
import { useSettingsStore } from './settings'

const pop = (key: string): Celebration => ({ kind: 'achievement', key, ruleId: key, tier: 'bronze', xp: 25 })
const withPopups = (celebrations: boolean) => useSettingsStore.setState({ app: { ...DEFAULT_SETTINGS, celebrations } })

describe('celebrations store (DECISIONS #167)', () => {
  afterEach(() => clearCelebrations())

  it('queues the pop-ups of one event after another', () => {
    withPopups(true)
    celebrate({ items: [pop('streak.3')], more: 0 })
    celebrate({ items: [pop('streak.4')], more: 2 })
    expect(useCelebrationStore.getState()).toEqual({ queue: [pop('streak.3'), pop('streak.4')], more: 2 })
    clearCelebrations()
    expect(useCelebrationStore.getState()).toEqual({ queue: [], more: 0 })
  })

  it('queues nothing when they are switched off, or when nothing unlocked', () => {
    withPopups(false)
    celebrate({ items: [pop('streak.3')], more: 0 })
    withPopups(true)
    celebrate({ items: [], more: 3 })
    expect(useCelebrationStore.getState()).toEqual({ queue: [], more: 0 })
  })
})
