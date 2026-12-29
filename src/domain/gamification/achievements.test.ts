import { describe, expect, expectTypeOf, it } from 'vitest'
import type { Tier } from '@/domain/types'
import {
  ACHIEVEMENT_CATEGORIES,
  ACHIEVEMENT_RULES,
  type AchievementCategory,
  achievementKey,
  type AchievementRule,
  type AchievementUnlock,
  evaluateAchievements,
  isAchievementRule,
  closestAchievements,
  achievementRule,
  collapseMilestones,
  milestoneTier,
  milestoneTrack,
  nextStreakGoal,
  nextTextMilestone,
  parseAchievementRules,
  ruleProgress,
  SENTENCE_MILESTONES,
} from './achievements'
import {
  GLOBAL_METRICS,
  type GlobalMetric,
  isGlobalMetric,
  isTextMetric,
  TEXT_METRICS,
  type TextMetric,
} from './metrics'

type SpecRow<M> = [
  id: string,
  metric: M,
  threshold: number,
  tier: Tier,
  category: AchievementCategory,
]

/** Spec §9.5 — applied to every text. */
const SPEC_TEXT_RULES: SpecRow<TextMetric>[] = [
  ['text.reps.1', 'textRepetitions', 1, 'bronze', 'text'],
  ['text.reps.7', 'textRepetitions', 7, 'bronze', 'text'],
  ['text.reps.21', 'textRepetitions', 21, 'silver', 'text'],
  ['text.reps.50', 'textRepetitions', 50, 'silver', 'text'],
  ['text.reps.100', 'textRepetitions', 100, 'gold', 'text'],
  ['text.reps.365', 'textRepetitions', 365, 'platinum', 'text'],
  ['text.reps.1000', 'textRepetitions', 1000, 'diamond', 'text'],
  ['text.streak.3', 'textBestDayStreak', 3, 'bronze', 'text'],
  ['text.streak.7', 'textBestDayStreak', 7, 'silver', 'text'],
  ['text.streak.30', 'textBestDayStreak', 30, 'gold', 'text'],
  ['text.streak.100', 'textBestDayStreak', 100, 'platinum', 'text'],
  ['text.perfect', 'textFlawless', 1, 'silver', 'text'],
  ['text.memory', 'textMemoryRuns', 1, 'gold', 'text'],
]

/** Spec §9.6. */
const SPEC_GLOBAL_RULES: SpecRow<GlobalMetric>[] = [
  ['streak.2', 'bestStreak', 2, 'bronze', 'streak'],
  ['streak.5', 'bestStreak', 5, 'bronze', 'streak'],
  ['streak.7', 'bestStreak', 7, 'silver', 'streak'],
  ['streak.14', 'bestStreak', 14, 'silver', 'streak'],
  ['streak.30', 'bestStreak', 30, 'gold', 'streak'],
  ['streak.60', 'bestStreak', 60, 'gold', 'streak'],
  ['streak.100', 'bestStreak', 100, 'platinum', 'streak'],
  ['streak.365', 'bestStreak', 365, 'diamond', 'streak'],
  ['weekly.5of7.x4', 'weeklyRhythmBest', 4, 'gold', 'consistency'],
  ['goal.days.30', 'goalDays', 30, 'gold', 'consistency'],
  ['daily.10', 'dailyMax', 10, 'bronze', 'daily'],
  ['daily.25', 'dailyMax', 25, 'bronze', 'daily'],
  ['daily.50', 'dailyMax', 50, 'silver', 'daily'],
  ['daily.100', 'dailyMax', 100, 'gold', 'daily'],
  ['daily.150', 'dailyMax', 150, 'platinum', 'daily'],
  ['total.100', 'totalSegments', 100, 'bronze', 'volume'],
  ['total.500', 'totalSegments', 500, 'silver', 'volume'],
  ['total.1000', 'totalSegments', 1000, 'gold', 'volume'],
  ['total.5000', 'totalSegments', 5000, 'platinum', 'volume'],
  ['total.10000', 'totalSegments', 10000, 'diamond', 'volume'],
  ['total.50000', 'totalSegments', 50000, 'diamond', 'volume'],
  ['session.first', 'sessionsCompleted', 1, 'bronze', 'sessions'],
  ['session.10', 'sessionsCompleted', 10, 'bronze', 'sessions'],
  ['session.50', 'sessionsCompleted', 50, 'silver', 'sessions'],
  ['session.100', 'sessionsCompleted', 100, 'gold', 'sessions'],
  ['session.perfect', 'perfectSessions', 1, 'silver', 'sessions'],
  ['session.long', 'fullSessions', 1, 'gold', 'sessions'],
  ['time.morning.7', 'morningDays', 7, 'silver', 'time'],
  ['time.evening.7', 'eveningDays', 7, 'silver', 'time'],
  ['create.1', 'ownTexts', 1, 'bronze', 'other'],
  ['create.5', 'ownTexts', 5, 'silver', 'other'],
  ['bilingual', 'bilingualDays', 1, 'silver', 'other'],
  ['comeback', 'comebacks', 1, 'bronze', 'other'],
  ['level.5', 'level', 5, 'silver', 'level'],
  ['level.10', 'level', 10, 'gold', 'level'],
  ['level.20', 'level', 20, 'diamond', 'level'],
]

/** Owner request 2026-09-27: the golden quarter-hour and the Bible challenge (DECISIONS). */
const ADDED_GLOBAL_RULES: SpecRow<GlobalMetric>[] = [
  ['golden.days.1', 'goldenDays', 1, 'bronze', 'golden'],
  ['golden.days.7', 'goldenDays', 7, 'silver', 'golden'],
  ['golden.days.30', 'goldenDays', 30, 'gold', 'golden'],
  ['golden.days.100', 'goldenDays', 100, 'platinum', 'golden'],
  ['golden.days.365', 'goldenDays', 365, 'diamond', 'golden'],
  ['bible.readings.1', 'bibleReadings', 1, 'bronze', 'bible'],
  ['bible.readings.7', 'bibleReadings', 7, 'bronze', 'bible'],
  ['bible.readings.30', 'bibleReadings', 30, 'silver', 'bible'],
  ['bible.readings.100', 'bibleReadings', 100, 'silver', 'bible'],
  ['bible.readings.365', 'bibleReadings', 365, 'gold', 'bible'],
  ['bible.readings.1000', 'bibleReadings', 1000, 'platinum', 'bible'],
  ['bible.books.1', 'bibleBooks', 1, 'silver', 'bible'],
  ['bible.books.10', 'bibleBooks', 10, 'gold', 'bible'],
  ['bible.nt', 'bibleNewTestament', 1, 'platinum', 'bible'],
  ['bible.ot', 'bibleOldTestament', 1, 'platinum', 'bible'],
  ['bible.whole', 'bibleWhole', 1, 'diamond', 'bible'],
]

/** Owner request 2026-12-13: the course Biblical Truths of God (DECISIONS #163). */
const COURSE_RULES: SpecRow<GlobalMetric>[] = [
  ['course.lessons.1', 'courseLessons', 1, 'bronze', 'course'],
  ['course.lessons.7', 'courseLessons', 7, 'bronze', 'course'],
  ['course.lessons.21', 'courseLessons', 21, 'silver', 'course'],
  ['course.lessons.50', 'courseLessons', 50, 'gold', 'course'],
  ['course.whole', 'courseWhole', 1, 'platinum', 'course'],
]

/** Owner request 2026-12-10: frequency, repetitions and regularity (DECISIONS #158). */
const FREQUENCY_TEXT_RULES: SpecRow<TextMetric>[] = [
  ['text.reps.3', 'textRepetitions', 3, 'bronze', 'text'],
  ['text.reps.12', 'textRepetitions', 12, 'bronze', 'text'],
  ['text.reps.77', 'textRepetitions', 77, 'silver', 'text'],
  ['text.reps.153', 'textRepetitions', 153, 'gold', 'text'],
  ['text.day.10', 'textBestDayRepetitions', 10, 'silver', 'text'],
  ['text.day.25', 'textBestDayRepetitions', 25, 'gold', 'text'],
]

const FREQUENCY_GLOBAL_RULES: SpecRow<GlobalMetric>[] = [
  ['streak.40', 'bestStreak', 40, 'gold', 'streak'],
  ['streak.1000', 'bestStreak', 1000, 'diamond', 'streak'],
  ['weekly.5of7.x1', 'weeklyRhythmBest', 1, 'bronze', 'consistency'],
  ['weekly.5of7.x12', 'weeklyRhythmBest', 12, 'platinum', 'consistency'],
  ['weekly.5of7.x52', 'weeklyRhythmBest', 52, 'diamond', 'consistency'],
  ['goal.days.1', 'goalDays', 1, 'bronze', 'consistency'],
  ['goal.days.7', 'goalDays', 7, 'bronze', 'consistency'],
  ['goal.days.100', 'goalDays', 100, 'platinum', 'consistency'],
  ['goal.days.365', 'goalDays', 365, 'diamond', 'consistency'],
  ['goal.streak.3', 'goalStreakBest', 3, 'bronze', 'consistency'],
  ['goal.streak.7', 'goalStreakBest', 7, 'silver', 'consistency'],
  ['goal.streak.21', 'goalStreakBest', 21, 'gold', 'consistency'],
  ['goal.streak.40', 'goalStreakBest', 40, 'platinum', 'consistency'],
  ['days.10', 'activeDays', 10, 'bronze', 'consistency'],
  ['days.40', 'activeDays', 40, 'silver', 'consistency'],
  ['days.100', 'activeDays', 100, 'gold', 'consistency'],
  ['days.365', 'activeDays', 365, 'platinum', 'consistency'],
  ['days.1000', 'activeDays', 1000, 'diamond', 'consistency'],
  ['month.full.1', 'fullMonths', 1, 'gold', 'consistency'],
  ['month.full.12', 'fullMonths', 12, 'diamond', 'consistency'],
  ['reps.total.10', 'totalRepetitions', 10, 'bronze', 'volume'],
  ['reps.total.100', 'totalRepetitions', 100, 'silver', 'volume'],
  ['reps.total.1000', 'totalRepetitions', 1000, 'gold', 'volume'],
  ['reps.total.10000', 'totalRepetitions', 10000, 'platinum', 'volume'],
  ['day.sessions.3', 'dailySessionsMax', 3, 'silver', 'sessions'],
  ['day.sessions.7', 'dailySessionsMax', 7, 'gold', 'sessions'],
  ['sunday.4', 'activeSundays', 4, 'bronze', 'time'],
  ['sunday.52', 'activeSundays', 52, 'gold', 'time'],
  ['hours.both.1', 'morningAndEveningDays', 1, 'bronze', 'time'],
  ['hours.both.30', 'morningAndEveningDays', 30, 'gold', 'time'],
  ['freeze.1', 'frozenDays', 1, 'bronze', 'other'],
]

/** More goals of regularity, Scripture and the course (DECISIONS #165). */
const MORE_GOALS_RULES: SpecRow<GlobalMetric>[] = [
  ['streak.3', 'bestStreak', 3, 'bronze', 'streak'],
  ['streak.4', 'bestStreak', 4, 'bronze', 'streak'],
  ['streak.6', 'bestStreak', 6, 'bronze', 'streak'],
  ['streak.11', 'bestStreak', 11, 'silver', 'streak'],
  ['streak.21', 'bestStreak', 21, 'silver', 'streak'],
  ['streak.90', 'bestStreak', 90, 'gold', 'streak'],
  ['streak.180', 'bestStreak', 180, 'platinum', 'streak'],
  ['bible.readings.3', 'bibleReadings', 3, 'bronze', 'bible'],
  ['bible.readings.14', 'bibleReadings', 14, 'bronze', 'bible'],
  ['bible.readings.50', 'bibleReadings', 50, 'silver', 'bible'],
  ['bible.readings.200', 'bibleReadings', 200, 'silver', 'bible'],
  ['bible.readings.500', 'bibleReadings', 500, 'gold', 'bible'],
  ['bible.readings.2000', 'bibleReadings', 2000, 'platinum', 'bible'],
  ['bible.group.law', 'bibleGroup.law', 5, 'platinum', 'bible'],
  ['bible.group.history', 'bibleGroup.history', 12, 'platinum', 'bible'],
  ['bible.group.wisdom', 'bibleGroup.wisdom', 5, 'platinum', 'bible'],
  ['bible.group.majorProphets', 'bibleGroup.majorProphets', 5, 'platinum', 'bible'],
  ['bible.group.minorProphets', 'bibleGroup.minorProphets', 12, 'gold', 'bible'],
  ['bible.group.gospels', 'bibleGroup.gospels', 4, 'gold', 'bible'],
  ['bible.group.paul', 'bibleGroup.paul', 13, 'gold', 'bible'],
  ['bible.group.general', 'bibleGroup.general', 8, 'gold', 'bible'],
  ['bible.group.deuterocanon', 'bibleGroup.deuterocanon', 9, 'gold', 'bible'],
  ['course.lessons.3', 'courseLessons', 3, 'bronze', 'course'],
  ['course.lessons.14', 'courseLessons', 14, 'bronze', 'course'],
  ['course.lessons.30', 'courseLessons', 30, 'silver', 'course'],
  ['course.lessons.70', 'courseLessons', 70, 'gold', 'course'],
  ['course.part.start', 'coursePart.start', 2, 'bronze', 'course'],
  ['course.part.school', 'coursePart.school', 10, 'silver', 'course'],
  ['course.part.heart', 'coursePart.heart', 9, 'silver', 'course'],
  ['course.part.exchange', 'coursePart.exchange', 11, 'silver', 'course'],
  ['course.part.foundations', 'coursePart.foundations', 13, 'silver', 'course'],
  ['course.part.prayer', 'coursePart.prayer', 5, 'silver', 'course'],
  ['course.part.love', 'coursePart.love', 13, 'silver', 'course'],
  ['course.part.identity', 'coursePart.identity', 13, 'silver', 'course'],
  ['course.part.grace', 'coursePart.grace', 9, 'gold', 'course'],
]

/** Novenas (DECISIONS #182). */
const NOVENA_RULES: SpecRow<GlobalMetric>[] = [
  ['novena.day.1', 'novenaDays', 1, 'bronze', 'novena'],
  ['novena.finished.1', 'novenasFinished', 1, 'silver', 'novena'],
  ['novena.finished.3', 'novenasFinished', 3, 'silver', 'novena'],
  ['novena.finished.9', 'novenasFinished', 9, 'gold', 'novena'],
  ['novena.finished.27', 'novenasFinished', 27, 'platinum', 'novena'],
]

const SPEC_HIDDEN = ['comeback', 'freeze.1', 'text.day.25', 'time.evening.7', 'time.morning.7']

function specRule(scope: 'global' | 'text') {
  return ([id, metric, threshold, tier, category]: SpecRow<GlobalMetric | TextMetric>) => ({
    id,
    scope,
    metric,
    threshold,
    tier,
    category,
    ...(SPEC_HIDDEN.includes(id) ? { hidden: true } : {}),
  })
}

const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1)
const byKey = (a: { key: string }, b: { key: string }) => (a.key < b.key ? -1 : 1)

function rule(id: string): AchievementRule {
  const found = ACHIEVEMENT_RULES.find((candidate) => candidate.id === id)
  if (!found) throw new Error(`No rule ${id}`)
  return found
}

function globalMetrics(values: Partial<Record<GlobalMetric, number>> = {}) {
  const zero = Object.fromEntries(GLOBAL_METRICS.map((metric) => [metric, 0]))
  return { ...(zero as Record<GlobalMetric, number>), ...values }
}

function textMetrics(values: Partial<Record<TextMetric, number>> = {}): Record<TextMetric, number> {
  return { textRepetitions: 0, textBestDayStreak: 0, textFlawless: 0, textMemoryRuns: 0, textBestDayRepetitions: 0, ...values }
}

describe('ACHIEVEMENT_RULES', () => {
  it('defines every rule of spec §9.5–9.6 exactly once', () => {
    const ids = ACHIEVEMENT_RULES.map((r) => r.id)
    expect(new Set(ids).size).toBe(ids.length)
    const expected = [
      ...SPEC_TEXT_RULES.map(specRule('text')),
      ...SPEC_GLOBAL_RULES.map(specRule('global')),
      ...ADDED_GLOBAL_RULES.map(specRule('global')),
      ...FREQUENCY_TEXT_RULES.map(specRule('text')),
      ...FREQUENCY_GLOBAL_RULES.map(specRule('global')),
      ...COURSE_RULES.map(specRule('global')),
      ...MORE_GOALS_RULES.map(specRule('global')),
      ...NOVENA_RULES.map(specRule('global')),
    ]
    const handcrafted = ACHIEVEMENT_RULES.filter((r) => r.family === undefined)
    expect(handcrafted).toHaveLength(147)
    expect([...handcrafted].sort(byId)).toEqual(expected.sort(byId))
    // Generated: a sentence milestone for every rung without a rule of its own, and one per book of the Bible.
    expect(ACHIEVEMENT_RULES).toHaveLength(147 + SENTENCE_MILESTONES.length - 6 + 75)
  })

  it('lists each family of achievements in rising thresholds, as the gallery shows them', () => {
    const families = new Map<string, number[]>()
    for (const r of ACHIEVEMENT_RULES) {
      const family = `${r.scope}:${r.metric}`
      families.set(family, [...(families.get(family) ?? []), r.threshold])
    }
    for (const [family, thresholds] of families) expect([family, thresholds]).toEqual([family, [...thresholds].sort((a, b) => a - b)])
  })

  it('measures text rules with text metrics and global rules with global metrics', () => {
    const mismatched = ACHIEVEMENT_RULES.filter((r) =>
      r.scope === 'text' ? !isTextMetric(r.metric) : !isGlobalMetric(r.metric),
    )
    expect(mismatched).toEqual([])
  })

  it('ties the metric type to the scope', () => {
    type GlobalRule = Extract<AchievementRule, { scope: 'global' }>
    type TextRule = Extract<AchievementRule, { scope: 'text' }>
    expectTypeOf<GlobalRule['metric']>().toEqualTypeOf<GlobalMetric>()
    expectTypeOf<TextRule['metric']>().toEqualTypeOf<TextMetric>()
  })

  it('uses every metric in at least one rule', () => {
    const measured = new Set(ACHIEVEMENT_RULES.map((r) => r.metric))
    expect([...GLOBAL_METRICS, ...TEXT_METRICS].filter((m) => !measured.has(m))).toEqual([])
  })

  it('hides only the surprise achievements', () => {
    const hidden = ACHIEVEMENT_RULES.filter((r) => r.hidden === true).map((r) => r.id)
    expect(hidden.sort()).toEqual(SPEC_HIDDEN)
  })

  it('groups rules into the known categories', () => {
    expect(ACHIEVEMENT_CATEGORIES).toEqual([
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
    ])
  })
})

describe('parseAchievementRules', () => {
  const VALID = {
    id: 'custom.rule',
    scope: 'global',
    metric: 'bestStreak',
    threshold: 3,
    tier: 'bronze',
    category: 'streak',
  }

  it('accepts well-formed rules', () => {
    const textRule = {
      ...VALID,
      id: 'custom.text',
      scope: 'text',
      metric: 'textRepetitions',
      category: 'text',
      hidden: true,
    }
    expect(parseAchievementRules([VALID, textRule])).toEqual([VALID, textRule])
    expect(isAchievementRule(VALID)).toBe(true)
  })

  it('rejects anything but an array', () => {
    expect(() => parseAchievementRules(VALID)).toThrow(TypeError)
  })

  it.each([
    ['no id', { ...VALID, id: undefined }],
    ['an empty id', { ...VALID, id: '' }],
    ['an unknown scope', { ...VALID, scope: 'user' }],
    ['an unknown metric', { ...VALID, metric: 'streak' }],
    ['a text metric in a global rule', { ...VALID, metric: 'textRepetitions' }],
    ['a global metric in a text rule', { ...VALID, scope: 'text', category: 'text' }],
    ['a zero threshold', { ...VALID, threshold: 0 }],
    ['a text threshold', { ...VALID, threshold: '3' }],
    ['an infinite threshold', { ...VALID, threshold: Number.POSITIVE_INFINITY }],
    ['an unknown tier', { ...VALID, tier: 'copper' }],
    ['an unknown category', { ...VALID, category: 'misc' }],
    ['a non-boolean hidden flag', { ...VALID, hidden: 'yes' }],
    ['a misspelled key', { ...VALID, hiden: true }],
    ['no object at all', null],
  ])('rejects a rule with %s', (_, invalid) => {
    expect(isAchievementRule(invalid)).toBe(false)
    expect(() => parseAchievementRules([VALID, { ...VALID, id: 'other' }, invalid])).toThrow(
      /index 2/,
    )
  })

  it('rejects duplicate ids', () => {
    expect(() => parseAchievementRules([VALID, { ...VALID }])).toThrow(/duplicate.*custom\.rule/i)
  })
})

describe('achievementKey', () => {
  it('uses the rule id for global rules and appends the text id for text rules', () => {
    expect(achievementKey('streak.7')).toBe('streak.7')
    expect(achievementKey('text.reps.100', 'our-father')).toBe('text.reps.100:our-father')
  })
})

describe('evaluateAchievements', () => {
  const streakRules = ACHIEVEMENT_RULES.filter((r) => r.metric === 'bestStreak')
  const evaluateStreak = (bestStreak: number) =>
    evaluateAchievements({
      rules: streakRules,
      global: globalMetrics({ bestStreak }),
      texts: [],
      unlocked: new Set(),
    })

  it('unlocks a global rule once its metric reaches the threshold', () => {
    expect(evaluateStreak(3)).toStrictEqual([
      { key: 'streak.2', ruleId: 'streak.2', tier: 'bronze' },
      { key: 'streak.3', ruleId: 'streak.3', tier: 'bronze' },
    ])
    expect(evaluateStreak(5).map((unlock) => unlock.key)).toEqual(['streak.2', 'streak.3', 'streak.4', 'streak.5'])
  })

  it('unlocks nothing for a fresh user', () => {
    const result = evaluateAchievements({
      rules: ACHIEVEMENT_RULES,
      global: globalMetrics({ level: 1 }),
      texts: [{ textId: 'our-father', metrics: textMetrics() }],
      unlocked: new Set(),
    })
    expect(result).toEqual([])
  })

  it('never returns achievements that are already unlocked', () => {
    const input = {
      rules: ACHIEVEMENT_RULES,
      global: globalMetrics({ bestStreak: 7, totalSegments: 120 }),
      texts: [{ textId: 't1', metrics: textMetrics({ textRepetitions: 3 }) }],
      unlocked: new Set(['streak.2']),
    }
    const first = evaluateAchievements(input)
    expect(first.map((u) => u.key).sort()).toEqual([
      'sentences.10',
      'sentences.25',
      'sentences.50',
      'streak.3',
      'streak.4',
      'streak.5',
      'streak.6',
      'streak.7',
      'text.reps.1:t1',
      'text.reps.3:t1',
      'total.100',
    ])
    const unlocked = new Set([...input.unlocked, ...first.map((u) => u.key)])
    expect(evaluateAchievements({ ...input, unlocked })).toEqual([])
  })

  it('evaluates text rules for every text, including a brand-new one', () => {
    const ourFather = textMetrics({ textRepetitions: 120, textBestDayStreak: 3 })
    const texts = [
      { textId: 'our-father', metrics: ourFather },
      { textId: 'brand-new', metrics: textMetrics({ textRepetitions: 1 }) },
    ]
    const unlocked = new Set(
      ['text.reps.1', 'text.reps.7', 'text.reps.21', 'text.reps.50'].map((id) =>
        achievementKey(id, 'our-father'),
      ),
    )
    const result = evaluateAchievements({
      rules: ACHIEVEMENT_RULES,
      global: globalMetrics(),
      texts,
      unlocked,
    })
    const unlock = (ruleId: string, textId: string, tier: Tier): AchievementUnlock => ({
      key: `${ruleId}:${textId}`,
      ruleId,
      textId,
      tier,
    })
    const expected = [
      unlock('text.reps.100', 'our-father', 'gold'),
      unlock('text.reps.3', 'our-father', 'bronze'),
      unlock('text.reps.12', 'our-father', 'bronze'),
      unlock('text.reps.77', 'our-father', 'silver'),
      unlock('text.streak.3', 'our-father', 'bronze'),
      unlock('text.reps.1', 'brand-new', 'bronze'),
    ]
    expect(result.sort(byKey)).toStrictEqual(expected.sort(byKey))
  })
})

describe('ruleProgress', () => {
  it('reports progress towards the threshold', () => {
    const centurion = rule('text.reps.100')
    expect(ruleProgress(centurion, 88)).toEqual({ current: 88, threshold: 100, ratio: 0.88 })
    expect(ruleProgress(centurion, 0)).toEqual({ current: 0, threshold: 100, ratio: 0 })
  })

  it('caps the current value at the threshold', () => {
    expect(ruleProgress(rule('streak.7'), 12)).toEqual({ current: 7, threshold: 7, ratio: 1 })
  })

  it('keeps current within 0…threshold and the ratio within 0…1 for odd values', () => {
    const centurion = rule('text.reps.100')
    expect(ruleProgress(centurion, -5)).toEqual({ current: 0, threshold: 100, ratio: 0 })
    expect(ruleProgress(centurion, Number.NaN)).toEqual({ current: 0, threshold: 100, ratio: 0 })
    const infinite = ruleProgress(centurion, Number.POSITIVE_INFINITY)
    expect(infinite).toEqual({ current: 100, threshold: 100, ratio: 1 })
  })
})

describe('nextTextMilestone', () => {
  const next = (textRepetitions: number, rules: readonly AchievementRule[] = ACHIEVEMENT_RULES) =>
    nextTextMilestone(textMetrics({ textRepetitions }), rules)

  it('names the next repetition milestone and how many repetitions are left', () => {
    expect(next(88)).toEqual({ rule: rule('text.reps.100'), remaining: 12 })
    expect(next(0)).toEqual({ rule: rule('text.reps.1'), remaining: 1 })
    expect(next(7)).toEqual({ rule: rule('text.reps.12'), remaining: 5 })
  })

  it('is null once every repetition milestone is reached', () => {
    expect(next(1000)).toBeNull()
    expect(next(1500)).toBeNull()
  })

  it('does not depend on the order of the rules', () => {
    expect(next(88, [...ACHIEVEMENT_RULES].reverse())?.rule.id).toBe('text.reps.100')
  })

  it('only considers repetition rules', () => {
    const others = ACHIEVEMENT_RULES.filter((r) => r.metric !== 'textRepetitions')
    expect(next(88, others)).toBeNull()
  })
})

describe('closestAchievements', () => {
  const rule = (id: string, metric: GlobalMetric, threshold: number, hidden?: boolean): AchievementRule => ({
    id,
    scope: 'global',
    metric,
    threshold,
    tier: 'bronze',
    category: 'streak',
    ...(hidden ? { hidden } : {}),
  })
  const metrics = (values: Partial<Record<GlobalMetric, number>>) =>
    Object.fromEntries(GLOBAL_METRICS.map((m) => [m, values[m] ?? 0])) as Record<GlobalMetric, number>

  it('takes the locked rules with the largest share done, most first', () => {
    const rules = [rule('a', 'bestStreak', 10), rule('b', 'bestStreak', 4), rule('c', 'bestStreak', 100), rule('d', 'bestStreak', 2)]
    const result = closestAchievements(rules, metrics({ bestStreak: 3 }), new Set(['d']), 2)
    expect(result.map((r) => r.rule.id)).toEqual(['b', 'a'])
    expect(result[0]).toMatchObject({ current: 3, threshold: 4, ratio: 0.75 })
  })

  it('leaves out rules not started, already reached, hidden or text-scoped', () => {
    const rules: AchievementRule[] = [
      rule('none', 'goalDays', 10),
      rule('reached', 'bestStreak', 3),
      rule('secret', 'bestStreak', 5, true),
      { id: 'txt', scope: 'text', metric: 'textRepetitions', threshold: 5, tier: 'bronze', category: 'text' },
      rule('ok', 'bestStreak', 7),
    ]
    expect(closestAchievements(rules, metrics({ bestStreak: 3 }), new Set()).map((r) => r.rule.id)).toEqual(['ok'])
  })

  it('breaks ties by the smaller threshold, then by rule order', () => {
    const rules = [rule('x', 'bestStreak', 20), rule('y', 'goalDays', 10), rule('z', 'sessionsCompleted', 10)]
    const result = closestAchievements(rules, metrics({ bestStreak: 10, goalDays: 5, sessionsCompleted: 5 }), new Set())
    expect(result.map((r) => r.rule.id)).toEqual(['y', 'z', 'x'])
  })

  it('leaves the sentence milestones to their own card (DECISIONS #165)', () => {
    const rules = [rule('m', 'totalSegments', 50), rule('ok', 'bestStreak', 7)]
    expect(closestAchievements(rules, metrics({ totalSegments: 49, bestStreak: 3 }), new Set()).map((r) => r.rule.id)).toEqual(['ok'])
  })

  it('shows a book half read (DECISIONS #165)', () => {
    const result = closestAchievements(ACHIEVEMENT_RULES, metrics({ 'bibleBook.GEN': 40 }), new Set())
    expect(result.map((r) => r.rule.id)).toEqual(['bible.book.GEN'])
    expect(result[0]).toMatchObject({ current: 40, threshold: 100, ratio: 0.4 })
  })
})

describe('sentence milestones (DECISIONS #165)', () => {
  it('climbs 10, 25, 50, then every 50 to 100 000, every 1 000 to 500 000 and every 10 000 to a million', () => {
    expect(SENTENCE_MILESTONES.slice(0, 6)).toEqual([10, 25, 50, 100, 150, 200])
    const at = (n: number) => SENTENCE_MILESTONES.indexOf(n)
    expect(SENTENCE_MILESTONES[at(99_950) + 1]).toBe(100_000)
    expect(SENTENCE_MILESTONES[at(100_000) + 1]).toBe(101_000)
    expect(SENTENCE_MILESTONES[at(499_000) + 1]).toBe(500_000)
    expect(SENTENCE_MILESTONES[at(500_000) + 1]).toBe(510_000)
    expect(SENTENCE_MILESTONES.at(-1)).toBe(1_000_000)
    expect(SENTENCE_MILESTONES).toHaveLength(3 + 1999 + 400 + 50)
    expect(SENTENCE_MILESTONES.every((n, i) => i === 0 || n > SENTENCE_MILESTONES[i - 1]!)).toBe(true)
  })

  it('makes round numbers worth more', () => {
    expect([150, 2_500, 3_000, 20_000, 300_000, 1_000_000].map(milestoneTier)).toEqual(['bronze', 'silver', 'gold', 'platinum', 'diamond', 'diamond'])
  })

  it('has exactly one rule per rung, keeping the named ones', () => {
    const track = ACHIEVEMENT_RULES.filter((r) => r.scope === 'global' && r.metric === 'totalSegments')
    expect(track.map((r) => r.threshold)).toEqual(SENTENCE_MILESTONES)
    expect(achievementRule('total.1000')).toMatchObject({ threshold: 1000, tier: 'gold' })
    expect(achievementRule('total.1000')?.family).toBeUndefined()
    expect(achievementRule('sentences.1250')).toEqual({
      id: 'sentences.1250',
      scope: 'global',
      metric: 'totalSegments',
      threshold: 1250,
      tier: 'bronze',
      category: 'volume',
      family: 'milestone',
    })
    expect(achievementRule('sentences.1000')).toBeUndefined()
  })

  it('tracks the rungs passed and the step to the next', () => {
    expect(milestoneTrack(ACHIEVEMENT_RULES, 0)).toMatchObject({ reached: 0, from: 0, ratio: 0, next: { threshold: 10 } })
    const mid = milestoneTrack(ACHIEVEMENT_RULES, 1234)
    expect(mid).toMatchObject({ rungs: SENTENCE_MILESTONES.length, reached: 26, from: 1200, next: { id: 'sentences.1250' }, last: { id: 'sentences.1200' } })
    expect(mid.ratio).toBeCloseTo(34 / 50)
    expect(milestoneTrack(ACHIEVEMENT_RULES, 1000).last?.id).toBe('total.1000')
    const done = milestoneTrack(ACHIEVEMENT_RULES, 2_000_000)
    expect(done).toMatchObject({ reached: SENTENCE_MILESTONES.length, ratio: 1 })
    expect(done.next).toBeUndefined()
  })

  it('folds a run of milestones into the highest, keeping everything else in order', () => {
    const unlocks = [{ ruleId: 'sentences.150' }, { ruleId: 'streak.3' }, { ruleId: 'total.100' }, { ruleId: 'sentences.200' }, { ruleId: 'bible.book.OBA' }]
    expect(collapseMilestones(unlocks)).toEqual({
      items: [{ ruleId: 'sentences.200' }, { ruleId: 'streak.3' }, { ruleId: 'bible.book.OBA' }],
      folded: 2,
    })
    expect(collapseMilestones([{ ruleId: 'streak.3' }])).toEqual({ items: [{ ruleId: 'streak.3' }], folded: 0 })
  })
})

describe('Bible book achievements (DECISIONS #165)', () => {
  it('has one per book, read to the end, sized by the book', () => {
    const books = ACHIEVEMENT_RULES.filter((r) => r.family === 'bibleBook')
    expect(books).toHaveLength(75)
    expect(achievementRule('bible.book.GEN')).toEqual({
      id: 'bible.book.GEN',
      scope: 'global',
      metric: 'bibleBook.GEN',
      threshold: 100,
      tier: 'gold',
      category: 'bible',
      family: 'bibleBook',
      unit: 'percent',
    })
    expect(['OBA', 'MRK', 'JHN', 'PSA'].map((book) => achievementRule(`bible.book.${book}`)?.tier)).toEqual(['bronze', 'silver', 'gold', 'platinum'])
  })
})

describe('nextStreakGoal (DECISIONS #165)', () => {
  it('names the next day count of a streak goal and the days left', () => {
    expect(nextStreakGoal(0, ACHIEVEMENT_RULES)).toEqual({ days: 2, left: 2 })
    expect(nextStreakGoal(5, ACHIEVEMENT_RULES)).toEqual({ days: 6, left: 1 })
    expect(nextStreakGoal(7, ACHIEVEMENT_RULES)).toEqual({ days: 11, left: 4 })
    expect(nextStreakGoal(95, ACHIEVEMENT_RULES)).toEqual({ days: 100, left: 5 })
  })

  it('is null past the last goal', () => {
    expect(nextStreakGoal(1000, ACHIEVEMENT_RULES)).toBeNull()
  })
})
