import { BIBLE_BOOKS, BOOK_CHAPTERS, isBookCode, sectionOf, type BibleSectionId, type BookCode } from '@/domain/bible/books'
import type { Tier } from '@/domain/types'
import type { GlobalMetric, TextMetric } from './metrics'
import { bibleBookMetric, isGlobalMetric, isTextMetric } from './metrics'
import rulesJson from './rules.json'
import { TIER_XP } from './xp'

export const ACHIEVEMENT_CATEGORIES = [
  'text',
  'streak',
  'consistency',
  'daily',
  'volume',
  'sessions',
  'time',
  'other',
  'level',
  'golden',
  'bible',
  'course',
  'novena',
] as const
export type AchievementCategory = (typeof ACHIEVEMENT_CATEGORIES)[number]

interface AchievementRuleBase {
  id: string
  /** Unlocks when the metric value is at least this (> 0). */
  threshold: number
  tier: Tier
  category: AchievementCategory
  /** Shown as "???" until unlocked. */
  hidden?: boolean
  /**
   * Set on rules generated in code (DECISIONS #165), whose copy is built from a pattern: `milestone` — a rung of the
   * sentence milestones; `bibleBook` — a book of the Bible read to the end. Never in `rules.json`.
   */
  family?: AchievementFamily
  /** The metric is a share in whole percent (a book read so far). */
  unit?: 'percent'
}

export type AchievementFamily = 'milestone' | 'bibleBook'

/** Evaluated once, against the global metrics. */
export interface GlobalAchievementRule extends AchievementRuleBase {
  scope: 'global'
  metric: GlobalMetric
}

/** Evaluated for every text, including texts created later. */
export interface TextAchievementRule extends AchievementRuleBase {
  scope: 'text'
  metric: TextMetric
}

/** One achievement template (spec §9.8); `scope` decides which metrics `metric` names. */
export type AchievementRule = GlobalAchievementRule | TextAchievementRule

export interface AchievementUnlock {
  key: string
  ruleId: string
  /** Set for text-scope rules only. */
  textId?: string
  tier: Tier
}

const RULE_KEYS: ReadonlySet<string> = new Set([
  'id',
  'scope',
  'metric',
  'threshold',
  'tier',
  'category',
  'hidden',
])
const CATEGORIES: ReadonlySet<string> = new Set(ACHIEVEMENT_CATEGORIES)

const isTier = (value: unknown): value is Tier =>
  typeof value === 'string' && Object.hasOwn(TIER_XP, value)

/** Shape check for one rule; unknown keys are rejected so typos in `rules.json` fail loudly. */
export function isAchievementRule(value: unknown): value is AchievementRule {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const rule = value as Record<string, unknown>
  if (Object.keys(rule).some((key) => !RULE_KEYS.has(key))) return false
  const { id, scope, metric, threshold, tier, category, hidden } = rule
  return (
    typeof id === 'string' &&
    id.length > 0 &&
    (scope === 'global' ? isGlobalMetric(metric) : scope === 'text' && isTextMetric(metric)) &&
    typeof threshold === 'number' &&
    Number.isFinite(threshold) &&
    threshold > 0 &&
    isTier(tier) &&
    typeof category === 'string' &&
    CATEGORIES.has(category) &&
    (hidden === undefined || typeof hidden === 'boolean')
  )
}

/** Validates a rule list (e.g. `rules.json`); throws on the first invalid or duplicate rule. */
export function parseAchievementRules(value: unknown): AchievementRule[] {
  if (!Array.isArray(value)) throw new TypeError('Achievement rules must be an array')
  const ids = new Set<string>()
  return value.map((rule: unknown, index) => {
    if (!isAchievementRule(rule)) {
      throw new TypeError(`Invalid achievement rule at index ${index}: ${JSON.stringify(rule)}`)
    }
    if (ids.has(rule.id)) throw new TypeError(`Duplicate achievement rule id: ${rule.id}`)
    ids.add(rule.id)
    return rule
  })
}

/** The metric of the sentence milestones: every rule on it is a rung of one track (DECISIONS #165). */
export const MILESTONE_METRIC = 'totalSegments' satisfies GlobalMetric

/**
 * The sentence milestones (DECISIONS #165): 10, 25, 50, then every 50 up to 100 000, every 1 000 up to 500 000 and
 * every 10 000 up to a million — a small win after about every session, for as long as anyone prays.
 */
export const SENTENCE_MILESTONES: readonly number[] = (() => {
  const rungs = [10, 25]
  for (let n = 50; n <= 100_000; n += 50) rungs.push(n)
  for (let n = 101_000; n <= 500_000; n += 1_000) rungs.push(n)
  for (let n = 510_000; n <= 1_000_000; n += 10_000) rungs.push(n)
  return rungs
})()

/** Round numbers weigh more: every 500 silver, 1 000 gold, 10 000 platinum, 100 000 diamond. */
export function milestoneTier(count: number): Tier {
  if (count % 100_000 === 0) return 'diamond'
  if (count % 10_000 === 0) return 'platinum'
  if (count % 1_000 === 0) return 'gold'
  if (count % 500 === 0) return 'silver'
  return 'bronze'
}

/** A book's achievement weighs as much as the book: up to 5 chapters bronze, 20 silver, 50 gold, more platinum. */
function bookTier(book: BookCode): Tier {
  const chapters = BOOK_CHAPTERS[book]
  if (chapters <= 5) return 'bronze'
  if (chapters <= 20) return 'silver'
  if (chapters <= 50) return 'gold'
  return 'platinum'
}

/**
 * The handcrafted rules with the generated ones put among their relatives: the milestone rungs that have no named
 * rule join the named ones (`total.*`) in rising order, where those stood; the books follow the last Bible rule.
 */
function withGeneratedRules(handcrafted: readonly AchievementRule[]): AchievementRule[] {
  const isTrack = (rule: AchievementRule) => rule.scope === 'global' && rule.metric === MILESTONE_METRIC
  const named = new Map(handcrafted.filter(isTrack).map((rule) => [rule.threshold, rule]))
  const track = SENTENCE_MILESTONES.map(
    (count): AchievementRule =>
      named.get(count) ?? { id: `sentences.${count}`, scope: 'global', metric: MILESTONE_METRIC, threshold: count, tier: milestoneTier(count), category: 'volume', family: 'milestone' },
  )
  const books = BIBLE_BOOKS.map(
    (book): AchievementRule => ({
      id: `bible.book.${book}`,
      scope: 'global',
      metric: bibleBookMetric(book),
      threshold: 100,
      tier: bookTier(book),
      category: 'bible',
      family: 'bibleBook',
      unit: 'percent',
    }),
  )
  const lastBible = handcrafted.findLastIndex((rule) => rule.category === 'bible')
  const rules: AchievementRule[] = []
  handcrafted.forEach((rule, index) => {
    if (isTrack(rule)) {
      if (rule === handcrafted.find(isTrack)) rules.push(...track)
    } else rules.push(rule)
    if (index === lastBible) rules.push(...books)
  })
  return rules
}

/** Every achievement: spec §9.5–9.6 and those added since, with the generated ones (DECISIONS #165), in gallery order. */
export const ACHIEVEMENT_RULES: readonly AchievementRule[] = withGeneratedRules(parseAchievementRules(rulesJson))

const RULES_BY_ID: ReadonlyMap<string, AchievementRule> = new Map(ACHIEVEMENT_RULES.map((rule) => [rule.id, rule]))

/** Lines of humour the sentence milestones take turns with (`achievements.milestone.quips.<n>`). */
export const MILESTONE_QUIPS = 20

/** The quip of a milestone rung, 1-based: neighbouring rungs never share one. */
export function milestoneQuip(count: number): number {
  return (Math.max(SENTENCE_MILESTONES.indexOf(count), 0) % MILESTONE_QUIPS) + 1
}

/** Quips each division of the canon has for its books (`achievements.bibleBook.quips.<section>.<n>`): up to three. */
export const quipsForSection = (books: number) => Math.min(3, books)

/** The book a `bibleBook` rule is about. */
export function bookOfRule(rule: Pick<AchievementRule, 'metric'>): BookCode | undefined {
  const code = rule.metric.startsWith('bibleBook.') ? rule.metric.slice('bibleBook.'.length) : ''
  return isBookCode(code) ? code : undefined
}

/** The quip of a book's achievement: its division's lines, in turn along the books. */
export function bookQuip(book: BookCode): { section: BibleSectionId; n: number } {
  const section = sectionOf(book)
  const index = (section.books as readonly string[]).indexOf(book)
  return { section: section.id, n: (index % quipsForSection(section.books.length)) + 1 }
}

/** The rule of an id, generated ones included. */
export function achievementRule(id: string): AchievementRule | undefined {
  return RULES_BY_ID.get(id)
}

/** Idempotency key of an unlock: `ruleId` for global rules, `ruleId:textId` for text rules. */
export function achievementKey(ruleId: string, textId?: string): string {
  return textId === undefined ? ruleId : `${ruleId}:${textId}`
}

/**
 * Achievements to unlock now: rules whose metric reached the threshold and whose key is not
 * in `unlocked`. Text rules are checked for every text. Order: rules, then texts, as given.
 */
export function evaluateAchievements(input: {
  rules: readonly AchievementRule[]
  global: Record<GlobalMetric, number>
  texts: ReadonlyArray<{ textId: string; metrics: Record<TextMetric, number> }>
  unlocked: ReadonlySet<string>
}): AchievementUnlock[] {
  const { rules, global, texts, unlocked } = input
  const unlocks: AchievementUnlock[] = []
  for (const rule of rules) {
    if (rule.scope === 'global') {
      const key = achievementKey(rule.id)
      if (!unlocked.has(key) && global[rule.metric] >= rule.threshold) {
        unlocks.push({ key, ruleId: rule.id, tier: rule.tier })
      }
      continue
    }
    for (const { textId, metrics } of texts) {
      const key = achievementKey(rule.id, textId)
      if (!unlocked.has(key) && metrics[rule.metric] >= rule.threshold) {
        unlocks.push({ key, ruleId: rule.id, textId, tier: rule.tier })
      }
    }
  }
  return unlocks
}

export interface RuleProgress {
  /** The metric value clamped to 0…threshold (NaN counts as 0). */
  current: number
  threshold: number
  /** `current / threshold`, always within 0…1. */
  ratio: number
}

export function ruleProgress(rule: AchievementRule, value: number): RuleProgress {
  const current = Number.isNaN(value) ? 0 : Math.min(Math.max(value, 0), rule.threshold)
  return { current, threshold: rule.threshold, ratio: current / rule.threshold }
}

/** The lowest text-repetition milestone above the current count, e.g. 88 → 100 (12 left). */
export function nextTextMilestone(
  metrics: Record<TextMetric, number>,
  rules: readonly AchievementRule[],
): { rule: TextAchievementRule; remaining: number } | null {
  const repetitions = metrics.textRepetitions
  let next: TextAchievementRule | undefined
  for (const rule of rules) {
    if (rule.scope !== 'text' || rule.metric !== 'textRepetitions') continue
    if (rule.threshold > repetitions && (!next || rule.threshold < next.threshold)) next = rule
  }
  return next ? { rule: next, remaining: next.threshold - repetitions } : null
}

/**
 * The locked global achievements nearest to unlocking (DECISIONS #161): started (more than 0) but not reached, not
 * hidden; the largest share done first, then the smaller threshold, then rule order. A goal in sight pulls harder than
 * a list of every lock.
 */
export function closestAchievements(
  rules: readonly AchievementRule[],
  global: Record<GlobalMetric, number>,
  unlocked: Pick<ReadonlySet<string>, 'has'>,
  limit = 3,
): Array<RuleProgress & { rule: GlobalAchievementRule }> {
  const started: Array<RuleProgress & { rule: GlobalAchievementRule; order: number }> = []
  rules.forEach((rule, order) => {
    // The sentence milestones have a card of their own (DECISIONS #165): a rung is always nearly reached.
    if (rule.scope !== 'global' || rule.hidden || rule.metric === MILESTONE_METRIC || unlocked.has(achievementKey(rule.id))) return
    const progress = ruleProgress(rule, global[rule.metric] ?? 0)
    if (progress.current > 0 && progress.ratio < 1) started.push({ ...progress, rule, order })
  })
  return started
    .sort((a, b) => b.ratio - a.ratio || a.threshold - b.threshold || a.order - b.order)
    .slice(0, limit)
    .map(({ order: _order, ...rest }) => rest)
}

export interface MilestoneTrack {
  /** Rungs on the track. */
  rungs: number
  /** Rungs at or below the value. */
  reached: number
  /** The highest rung reached. */
  last?: GlobalAchievementRule
  /** The next rung; absent past the last one. */
  next?: GlobalAchievementRule
  /** The threshold of the last rung reached (0 before the first): the step to `next` starts there. */
  from: number
  /** Share of the step from `from` to `next` done, 0…1 (1 past the last rung). */
  ratio: number
}

/** Where the sentence milestones stand for a number of sentences said (DECISIONS #165). */
export function milestoneTrack(rules: readonly AchievementRule[], sentences: number): MilestoneTrack {
  const track = rules
    .filter((rule): rule is GlobalAchievementRule => rule.scope === 'global' && rule.metric === MILESTONE_METRIC)
    .sort((a, b) => a.threshold - b.threshold)
  const value = Number.isNaN(sentences) ? 0 : Math.max(0, sentences)
  const reached = track.filter((rule) => rule.threshold <= value).length
  const last = track[reached - 1]
  const next = track[reached]
  const from = last?.threshold ?? 0
  const ratio = next ? (value - from) / (next.threshold - from) : 1
  return { rungs: track.length, reached, last, next, from, ratio }
}

/**
 * Unlocks as people read them: a run of sentence milestones (a veteran's first evaluation after an update unlocks
 * hundreds) folds into the highest one, in the place of the first; `folded` counts the ones left out.
 */
export function collapseMilestones<T extends { ruleId: string }>(unlocks: readonly T[]): { items: T[]; folded: number } {
  const isRung = (unlock: T) => {
    const rule = RULES_BY_ID.get(unlock.ruleId)
    return rule?.scope === 'global' && rule.metric === MILESTONE_METRIC
  }
  const rungs = unlocks.filter(isRung)
  if (rungs.length <= 1) return { items: [...unlocks], folded: 0 }
  const highest = rungs.reduce((top, unlock) => (RULES_BY_ID.get(unlock.ruleId)!.threshold > RULES_BY_ID.get(top.ruleId)!.threshold ? unlock : top))
  const first = rungs[0]
  const items = unlocks.filter((unlock) => !isRung(unlock) || unlock === first).map((unlock) => (unlock === first ? highest : unlock))
  return { items, folded: rungs.length - 1 }
}

/** The next goal of a streak of days in a row (2, 3, 4… days, DECISIONS #165) above the current streak, or null past the last. */
export function nextStreakGoal(current: number, rules: readonly AchievementRule[]): { days: number; left: number } | null {
  let days: number | undefined
  for (const rule of rules) {
    if (rule.scope !== 'global' || rule.metric !== 'bestStreak' || rule.threshold <= current) continue
    if (days === undefined || rule.threshold < days) days = rule.threshold
  }
  return days === undefined ? null : { days, left: days - current }
}
