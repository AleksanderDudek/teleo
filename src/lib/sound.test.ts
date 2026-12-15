import { afterEach, describe, expect, it, vi } from 'vitest'
import { fanfarePlan } from '@/domain/feedback/fanfare'
import { playAchievement, playFanfare, playLevelUp, preloadFanfare } from './sound'

describe('fanfare playback without audio', () => {
  it('never throws and plays nothing when there is no AudioContext', async () => {
    expect(() => preloadFanfare(fanfarePlan(1))).not.toThrow()
    await expect(playFanfare(fanfarePlan(1))).resolves.toBeNull()
  })

  it('rings no medal and no level either, quietly (DECISIONS #167)', () => {
    expect(() => playAchievement('diamond')).not.toThrow()
    expect(() => playLevelUp()).not.toThrow()
  })
})

describe('fanfare playback with a context that will not resume', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it('gives up after a short wait instead of hanging', async () => {
    class StuckContext {
      state = 'suspended'
      resume() {
        return new Promise<void>(() => {})
      }
    }
    vi.stubGlobal('window', { AudioContext: StuckContext })
    vi.stubGlobal('document', { visibilityState: 'visible' })
    vi.useFakeTimers()
    vi.resetModules()
    const sound = await import('@/lib/sound')
    const result = sound.playFanfare(fanfarePlan(1))
    await vi.advanceTimersByTimeAsync(300)
    await expect(result).resolves.toBeNull()
  })
})
