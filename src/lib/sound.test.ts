import { describe, expect, it } from 'vitest'
import { fanfarePlan } from '@/domain/feedback/fanfare'
import { playFanfare, preloadFanfare } from './sound'

describe('fanfare playback without audio', () => {
  it('never throws and plays nothing when there is no AudioContext', async () => {
    expect(() => preloadFanfare(fanfarePlan(1))).not.toThrow()
    await expect(playFanfare(fanfarePlan(1))).resolves.toBeNull()
  })
})
