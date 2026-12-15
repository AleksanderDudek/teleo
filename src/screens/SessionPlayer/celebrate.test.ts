import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'
import type { ProgressOutcome } from '@/services/practice'
import { celebrationLines, MAX_UNLOCK_LINES } from './celebrate'

/** Echoes the key and its options, so the test reads what would be translated. */
const t = ((key: string, options?: Record<string, unknown>) => (options ? `${key} ${JSON.stringify(options)}` : key)) as unknown as TFunction

const outcome = (ruleIds: string[]): ProgressOutcome => ({
  xpGained: 0,
  unlocked: ruleIds.map((ruleId) => ({ key: ruleId, ruleId, tier: 'bronze', xp: 10 })),
  streak: 1,
  goalReached: false,
  goalProgress: { done: 1, goal: 10 },
  freezeEarned: false,
})

describe('celebrationLines', () => {
  it('names every unlock when there are few', () => {
    expect(celebrationLines(outcome(['a', 'b']), t)).toEqual(['celebrate.unlocked: achievements.a.name', 'celebrate.unlocked: achievements.b.name'])
  })

  it('names three and counts the rest when a veteran unlocks many at once (DECISIONS #158)', () => {
    const lines = celebrationLines(outcome(['a', 'b', 'c', 'd', 'e']), t)
    expect(MAX_UNLOCK_LINES).toBe(3)
    expect(lines).toEqual([
      'celebrate.unlocked: achievements.a.name',
      'celebrate.unlocked: achievements.b.name',
      'celebrate.unlocked: achievements.c.name',
      'celebrate.more {"n":2}',
    ])
  })

  it('names only the highest of a run of sentence milestones and counts the others (DECISIONS #165)', () => {
    const lines = celebrationLines(outcome(['sentences.10', 'sentences.25', 'streak.3', 'sentences.50']), t)
    expect(lines).toEqual(['celebrate.unlocked: achievements.milestone.name {"count":50}', 'celebrate.unlocked: achievements.streak.3.name', 'celebrate.more {"n":2}'])
  })

  it('leaves achievements and the level to the pop-ups when they are on, keeping the rest (DECISIONS #167)', () => {
    const event = { ...outcome(['a']), freezeEarned: true, levelUp: { from: 2, to: 3 } }
    expect(celebrationLines(event, t, { popups: true })).toEqual(['celebrate.freezeEarned'])
    expect(celebrationLines(event, t)).toContain('celebrate.unlocked: achievements.a.name')
  })
})
