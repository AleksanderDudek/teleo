import { describe, expect, it } from 'vitest'
import { achievementRule, type AchievementRule } from '@/domain/gamification/achievements'
import {
  achievementNotes,
  CELEBRATION_STYLE,
  celebrationQueue,
  confettiPieces,
  levelUpNotes,
  MAX_CELEBRATIONS,
  nextOnTrack,
  seedOf,
  TIER_ORDER,
  type UnlockLike,
} from './celebration'

const unlock = (ruleId: string, extra: Partial<UnlockLike> = {}): UnlockLike => {
  const rule = achievementRule(ruleId)
  if (!rule) throw new Error(`no rule ${ruleId}`)
  return { key: ruleId, ruleId, tier: rule.tier, xp: 10, ...extra }
}

describe('nextOnTrack', () => {
  it('finds the next goal of the same kind', () => {
    expect(nextOnTrack(achievementRule('streak.3')!)?.id).toBe('streak.4')
    expect(nextOnTrack(achievementRule('sentences.150')!)?.id).toBe('sentences.200')
  })

  it('has none past the last rung or for a book read to the end', () => {
    expect(nextOnTrack(achievementRule('sentences.1000000')!)).toBeUndefined()
    expect(nextOnTrack(achievementRule('bible.book.GEN')!)).toBeUndefined()
  })

  it('never points at a hidden achievement', () => {
    const rules: AchievementRule[] = [
      { id: 'a', scope: 'global', metric: 'bestStreak', threshold: 1, tier: 'bronze', category: 'streak' },
      { id: 'b', scope: 'global', metric: 'bestStreak', threshold: 2, tier: 'bronze', category: 'streak', hidden: true },
      { id: 'c', scope: 'global', metric: 'bestStreak', threshold: 3, tier: 'silver', category: 'streak' },
    ]
    expect(nextOnTrack(rules[0]!, rules)?.id).toBe('c')
  })
})

describe('celebrationQueue', () => {
  it('pops up every achievement with its next goal and how far along it is', () => {
    const { items, more } = celebrationQueue({ unlocked: [unlock('streak.3', { value: 3 })] })
    expect(more).toBe(0)
    expect(items).toEqual([{ kind: 'achievement', key: 'streak.3', ruleId: 'streak.3', tier: 'bronze', xp: 10, next: { ruleId: 'streak.4', value: 3, threshold: 4 } }])
  })

  it('measures the way to the next goal from the real value, not the threshold passed', () => {
    const { items } = celebrationQueue({ unlocked: [unlock('sentences.1200', { value: 1234 })] })
    expect(items[0]).toMatchObject({ next: { ruleId: 'sentences.1250', value: 1234, threshold: 1250 } })
  })

  it('folds a run of milestones into the highest and counts the rest', () => {
    const run = ['sentences.10', 'sentences.25', 'sentences.50'].map((id) => unlock(id, { value: 60 }))
    const { items, more } = celebrationQueue({ unlocked: run })
    expect(items.map((item) => item.key)).toEqual(['sentences.50'])
    expect(more).toBe(2)
  })

  it(`shows the ${MAX_CELEBRATIONS} biggest from the smallest up, so the last one is the peak`, () => {
    const unlocked = [unlock('streak.90'), unlock('streak.3'), unlock('streak.21'), unlock('streak.4'), unlock('streak.180')]
    const { items, more } = celebrationQueue({ unlocked })
    const tiers = items.map((item) => (item.kind === 'achievement' ? item.tier : 'level'))
    expect(items).toHaveLength(MAX_CELEBRATIONS)
    expect(tiers).toEqual(['silver', 'gold', 'platinum'])
    expect(more).toBe(2)
  })

  it('keeps the order things happened in within one tier', () => {
    const { items } = celebrationQueue({ unlocked: [unlock('streak.4'), unlock('streak.3')] })
    expect(items.map((item) => item.key)).toEqual(['streak.4', 'streak.3'])
  })

  it('ends with the new level, unless an achievement already names it', () => {
    expect(celebrationQueue({ unlocked: [unlock('streak.3')], levelUp: { to: 4 } }).items.at(-1)).toEqual({ kind: 'level', key: 'level:4', level: 4 })
    const named = celebrationQueue({ unlocked: [unlock('level.5')], levelUp: { to: 5 } })
    expect(named.items.map((item) => item.kind)).toEqual(['achievement'])
  })

  it('is empty when nothing happened', () => {
    expect(celebrationQueue({ unlocked: [] })).toEqual({ items: [], more: 0 })
  })
})

describe('the size of the moment', () => {
  it('grows with the tier', () => {
    const styles = TIER_ORDER.map((tier) => CELEBRATION_STYLE[tier])
    for (let i = 1; i < styles.length; i++) {
      expect(styles[i]!.seconds).toBeGreaterThan(styles[i - 1]!.seconds)
      expect(styles[i]!.confetti).toBeGreaterThan(styles[i - 1]!.confetti)
    }
  })

  it('plays a longer run for a bigger medal, softly', () => {
    const lengths = TIER_ORDER.map((tier) => achievementNotes(tier).length)
    for (let i = 1; i < lengths.length; i++) expect(lengths[i]).toBeGreaterThan(lengths[i - 1]!)
    for (const tier of TIER_ORDER) {
      for (const n of achievementNotes(tier)) {
        expect(n.gain).toBeGreaterThan(0)
        expect(n.gain).toBeLessThanOrEqual(0.1)
        expect(n.frequency).toBeGreaterThan(200)
      }
    }
    expect(levelUpNotes().length).toBeGreaterThan(achievementNotes('gold').length)
  })
})

describe('confettiPieces', () => {
  it('bursts the same way for the same seed and differently for another', () => {
    expect(confettiPieces(20, 7)).toEqual(confettiPieces(20, 7))
    expect(confettiPieces(20, 7)).not.toEqual(confettiPieces(20, 8))
    expect(seedOf('streak.3')).toBe(seedOf('streak.3'))
    expect(seedOf('streak.3')).not.toBe(seedOf('streak.4'))
  })

  it('keeps every piece on screen and in sensible ranges', () => {
    const pieces = confettiPieces(60, 42)
    expect(pieces).toHaveLength(60)
    for (const piece of pieces) {
      expect(Math.hypot(piece.dx, piece.dy)).toBeLessThan(300)
      expect(piece.delay).toBeGreaterThanOrEqual(0)
      expect(piece.duration).toBeGreaterThan(1)
      expect(piece.size).toBeGreaterThanOrEqual(6)
      expect([0, 1, 2, 3, 4]).toContain(piece.color)
    }
    expect(confettiPieces(-3, 1)).toEqual([])
  })
})
