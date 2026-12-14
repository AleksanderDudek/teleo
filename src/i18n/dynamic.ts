import type { TFunction } from 'i18next'
import { fanfarePlan } from '@/domain/feedback/fanfare'
import { achievementRule, bookOfRule, bookQuip, milestoneQuip, toRoman } from '@/domain/gamification'
import type { AchievementRule } from '@/domain/gamification'
import { indexForSearch, type SearchIndex } from '@/domain/text/librarySearch'
import { areaOf, needsOf } from '@/domain/text/needs'

/**
 * Keys built at runtime (rule ids, level numbers) can't be checked by the typed
 * `t`; they are covered by tests instead (every rule/level has PL + EN strings).
 */
function tKey(t: TFunction, key: string, options?: Record<string, unknown>): string {
  return (t as unknown as (k: string, o?: Record<string, unknown>) => string)(key, options)
}

/**
 * A generated rule (DECISIONS #165) has copy built from a pattern: a sentence milestone names its count, a book of
 * the Bible its name; the quips take turns from a small set. Every other rule has its own strings under its id.
 */
function generated(ruleId: string): { kind: 'milestone'; count: number } | { kind: 'bibleBook'; book: string; quip: string } | undefined {
  const rule = achievementRule(ruleId)
  if (rule?.family === 'milestone') return { kind: 'milestone', count: rule.threshold }
  const book = rule?.family === 'bibleBook' ? bookOfRule(rule) : undefined
  if (!book) return undefined
  const { section, n } = bookQuip(book)
  return { kind: 'bibleBook', book, quip: `${section}.${n}` }
}

export function achievementName(t: TFunction, ruleId: string): string {
  const family = generated(ruleId)
  if (family?.kind === 'milestone') return tKey(t, 'achievements.milestone.name', { count: family.count })
  if (family?.kind === 'bibleBook') return tKey(t, `bible.books.${family.book}`)
  return tKey(t, `achievements.${ruleId}.name`)
}

export function achievementDescription(t: TFunction, ruleId: string, textTitle?: string): string {
  const family = generated(ruleId)
  if (family?.kind === 'milestone') return tKey(t, 'achievements.milestone.desc', { count: family.count })
  if (family?.kind === 'bibleBook') return tKey(t, 'achievements.bibleBook.desc')
  return tKey(t, `achievements.${ruleId}.desc`, { title: textTitle ?? '' })
}

/** The line of humour shown once an achievement is unlocked (DECISIONS #158). */
export function achievementQuip(t: TFunction, ruleId: string): string {
  const family = generated(ruleId)
  if (family?.kind === 'milestone') return tKey(t, `achievements.milestone.quips.${milestoneQuip(family.count)}`)
  if (family?.kind === 'bibleBook') return tKey(t, `achievements.bibleBook.quips.${family.quip}`)
  return tKey(t, `achievements.${ruleId}.quip`)
}

/** The fanfare's line of the day (DECISIONS #159). */
export function fanfareQuip(t: TFunction, goalDays: number): string {
  return tKey(t, `fanfare.quips.${fanfarePlan(goalDays).quip}`)
}

export function tierName(t: TFunction, tier: AchievementRule['tier']): string {
  return tKey(t, `tiers.${tier}`)
}

/** "Sprout", or "Teleo II" past level 20. */
export function levelName(t: TFunction, level: number): string {
  if (level <= 20) return tKey(t, `levelNames.${level}`)
  return t('level.circle', { roman: toRoman(level - 20) })
}

/** A text as the library and the text picker search it: with the names of its needs and their areas (DECISIONS #130). */
export function textSearchIndex(
  t: TFunction,
  text: { title: string; tags: readonly string[]; body: string; needs?: readonly string[]; note?: string },
): SearchIndex {
  const needs = needsOf(text)
  const labels = [
    ...needs.map((need) => t(`needs.items.${need}`)),
    ...new Set(needs.map((need) => t(`needs.areas.${areaOf(need)}`))),
  ]
  return indexForSearch({ title: text.title, labels, tags: text.tags, body: text.body, note: text.note })
}
