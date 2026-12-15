import { ACHIEVEMENT_RULES, collapseMilestones, type AchievementRule } from '@/domain/gamification/achievements'
import type { Tier } from '@/domain/types'
import type { ChimeNote } from './chime'

/** From the smallest reward to the biggest. */
export const TIER_ORDER: readonly Tier[] = ['bronze', 'silver', 'gold', 'platinum', 'diamond']

export const tierRank = (tier: Tier): number => TIER_ORDER.indexOf(tier)

export interface CelebrationStyle {
  /** The pop-up moves on by itself after this long. */
  seconds: number
  /** Pieces of confetti bursting from the medal. */
  confetti: number
  /** `navigator.vibrate` pattern, ms. */
  vibrate: readonly number[]
}

/** The bigger the medal, the bigger the moment (DECISIONS #167). */
export const CELEBRATION_STYLE: Record<Tier, CelebrationStyle> = {
  bronze: { seconds: 4.5, confetti: 20, vibrate: [30, 60, 30] },
  silver: { seconds: 5, confetti: 28, vibrate: [30, 50, 30, 50, 50] },
  gold: { seconds: 5.5, confetti: 38, vibrate: [40, 50, 40, 50, 90] },
  platinum: { seconds: 6, confetti: 46, vibrate: [40, 40, 40, 40, 40, 40, 130] },
  diamond: { seconds: 7, confetti: 60, vibrate: [50, 40, 50, 40, 50, 40, 220] },
}

/** A new level is celebrated like gold. */
export const LEVEL_STYLE: CelebrationStyle = CELEBRATION_STYLE.gold

/** The next achievement of the same kind, and how far along the way to it is. */
export interface CelebrationNext {
  ruleId: string
  value: number
  threshold: number
}

export type Celebration =
  | { kind: 'achievement'; key: string; ruleId: string; textId?: string; tier: Tier; xp: number; next?: CelebrationNext }
  | { kind: 'level'; key: string; level: number }

export interface CelebrationQueue {
  items: Celebration[]
  /** Unlocked at the same time but not shown one by one (they are listed on the summary and in the gallery). */
  more: number
}

/** Pop-ups per event at most: a veteran's first sentence after an update can unlock dozens at once. */
export const MAX_CELEBRATIONS = 3

export interface UnlockLike {
  key: string
  ruleId: string
  textId?: string
  tier: Tier
  xp: number
  /** The metric's value when it unlocked; past the threshold when a step jumped over it. */
  value?: number
}

const RULES_BY_ID = new Map(ACHIEVEMENT_RULES.map((rule) => [rule.id, rule]))

export const styleOf = (item: Celebration): CelebrationStyle => (item.kind === 'level' ? LEVEL_STYLE : CELEBRATION_STYLE[item.tier])

/**
 * The next goal on the same track: the same metric and scope, the smallest threshold above, never a hidden one
 * (a surprise stays a surprise). Two days in a row → three; milestone 150 → 200; none past the last.
 */
export function nextOnTrack(rule: AchievementRule, rules: readonly AchievementRule[] = ACHIEVEMENT_RULES): AchievementRule | undefined {
  let next: AchievementRule | undefined
  for (const candidate of rules) {
    if (candidate.scope !== rule.scope || candidate.metric !== rule.metric || candidate.hidden) continue
    if (candidate.threshold <= rule.threshold) continue
    if (!next || candidate.threshold < next.threshold) next = candidate
  }
  return next
}

function achievementCard(unlock: UnlockLike, rules: readonly AchievementRule[]): Celebration {
  const card: Celebration = { kind: 'achievement', key: unlock.key, ruleId: unlock.ruleId, tier: unlock.tier, xp: unlock.xp }
  if (unlock.textId !== undefined) card.textId = unlock.textId
  const rule = rules.find((candidate) => candidate.id === unlock.ruleId) ?? RULES_BY_ID.get(unlock.ruleId)
  const next = rule && nextOnTrack(rule, rules)
  if (rule && next) {
    const value = Math.max(unlock.value ?? rule.threshold, rule.threshold)
    if (value < next.threshold) card.next = { ruleId: next.id, value, threshold: next.threshold }
  }
  return card
}

/**
 * What a practice event pops up, in order (DECISIONS #167). A run of sentence milestones folds into its highest
 * rung; of the rest the `max` biggest are shown, from the smallest up, so the last is the peak; a new level comes
 * last — unless a `level.*` achievement for that very level is already among them.
 */
export function celebrationQueue(
  input: { unlocked: readonly UnlockLike[]; levelUp?: { to: number }; rules?: readonly AchievementRule[] },
  max = MAX_CELEBRATIONS,
): CelebrationQueue {
  const rules = input.rules ?? ACHIEVEMENT_RULES
  const { items, folded } = collapseMilestones(input.unlocked)
  const ranked = items.map((unlock, order) => ({ unlock, order }))
  const shown = [...ranked]
    .sort((a, b) => tierRank(b.unlock.tier) - tierRank(a.unlock.tier) || a.order - b.order)
    .slice(0, Math.max(0, max))
    .sort((a, b) => tierRank(a.unlock.tier) - tierRank(b.unlock.tier) || a.order - b.order)
  const cards = shown.map(({ unlock }) => achievementCard(unlock, rules))
  const levelUp = input.levelUp
  if (levelUp) {
    const named = shown.some(({ unlock }) => {
      const rule = rules.find((candidate) => candidate.id === unlock.ruleId)
      return rule?.scope === 'global' && rule.metric === 'level' && rule.threshold === levelUp.to
    })
    if (!named) cards.push({ kind: 'level', key: `level:${levelUp.to}`, level: levelUp.to })
  }
  return { items: cards, more: items.length - shown.length + folded }
}

/** C major from C5, two octaves and a bit: every note of the fanfare sits in it. */
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093] as const

const note = (frequency: number, delay: number, duration: number, gain: number): ChimeNote => ({ frequency, delay, duration, gain })

/**
 * The medal's sound, synthesized like the chimes: a run up the pentatonic that grows with the tier (three notes for
 * bronze, nine for diamond), then a held major chord, and from gold up a high sparkle over it.
 */
export function achievementNotes(tier: Tier): ChimeNote[] {
  const rank = Math.max(0, tierRank(tier))
  const steps = [3, 4, 5, 7, 9][rank]!
  const run = [0, 2, 3, 4, 5, 7, 8, 9, 10]
  const notes: ChimeNote[] = []
  const gap = 0.075
  for (let i = 0; i < steps; i++) notes.push(note(SCALE[run[i]!]!, i * gap, 0.45, 0.06))
  const chordAt = steps * gap + 0.04
  const hold = 1.2 + rank * 0.25
  notes.push(note(523.25, chordAt, hold, 0.05), note(659.25, chordAt, hold, 0.045), note(783.99, chordAt, hold, 0.04), note(1046.5, chordAt, hold + 0.2, 0.06))
  if (rank >= 2) {
    for (let i = 0; i < rank; i++) notes.push(note(2093 * (i % 2 === 0 ? 1 : 1.25), chordAt + 0.18 + i * 0.12, 0.35, 0.018))
  }
  return notes
}

/** A new level: the same rising run as gold, ending on a fuller chord with the octave below. */
export function levelUpNotes(): ChimeNote[] {
  const notes = achievementNotes('gold')
  const chordAt = notes[5]!.delay
  return [...notes, note(261.63, chordAt, 1.8, 0.045)]
}

export interface ConfettiPiece {
  /** Where it lands, px from the medal's centre. */
  dx: number
  dy: number
  /** Degrees it turns on the way. */
  rotate: number
  /** Seconds before it flies. */
  delay: number
  /** Seconds in the air. */
  duration: number
  /** px */
  size: number
  shape: 'leaf' | 'dot' | 'strip'
  /** 0 = the tier's metal, 1 = gold, 2 = lapis, 3 = verdigris, 4 = cinnabar. */
  color: 0 | 1 | 2 | 3 | 4
}

/** A small seeded generator (mulberry32): the same medal bursts the same way, and tests can count on it. */
function random(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let x = state
    x = Math.imul(x ^ (x >>> 15), x | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

/** A string's seed for {@link confettiPieces}. */
export function seedOf(text: string): number {
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619)
  return hash >>> 0
}

const SHAPES = ['leaf', 'dot', 'strip'] as const

/** A burst all round the medal, a little more upwards, every piece somewhere else. */
export function confettiPieces(count: number, seed: number): ConfettiPiece[] {
  const next = random(seed)
  const total = Math.max(0, Math.trunc(count))
  return Array.from({ length: total }, (_, i) => {
    const angle = ((i + next() * 0.8) / Math.max(1, total)) * Math.PI * 2
    const distance = 90 + next() * 150
    return {
      dx: Math.round(Math.cos(angle) * distance),
      dy: Math.round(Math.sin(angle) * distance * 0.9 - 30),
      rotate: Math.round((next() - 0.5) * 720),
      delay: Math.round(next() * 250) / 1000,
      duration: Math.round(1100 + next() * 700) / 1000,
      size: Math.round(6 + next() * 7),
      shape: SHAPES[Math.floor(next() * SHAPES.length)]!,
      color: Math.floor(next() * 5) as ConfettiPiece['color'],
    }
  })
}
