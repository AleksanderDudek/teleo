import type { TFunction } from 'i18next'
import { collapseMilestones, XP_RULES } from '@/domain/gamification'
import { achievementName, levelName } from '@/i18n/dynamic'
import type { ProgressOutcome } from '@/services/practice'
import type { TaskAdvance } from '@/services/tasks'

/** Unlock lines the player shows at most; the summary lists them all. */
export const MAX_UNLOCK_LINES = 3

/**
 * One quiet line per thing a practice event unlocked (goal, freeze, achievements,
 * level), shown inside the player; the summary lists everything again at the end.
 * With the achievement pop-ups on (DECISIONS #167) achievements and the level pop up
 * instead, and only the rest stays a line.
 */
export function celebrationLines(
  outcome: ProgressOutcome & { taskProgress?: TaskAdvance[] },
  t: TFunction,
  { popups = false }: { popups?: boolean } = {},
): string[] {
  const lines: string[] = []
  if (outcome.goalReached) lines.push(t('celebrate.goalReached', { xp: XP_RULES.dailyGoal }))
  if (outcome.freezeEarned) lines.push(t('celebrate.freezeEarned'))
  for (const task of outcome.taskProgress ?? []) lines.push(t('celebrate.task', { done: task.done, of: task.of }))
  if (popups) return lines
  // A run of sentence milestones (a veteran's first sentence after an update) names only the highest (DECISIONS #165).
  const { items, folded } = collapseMilestones(outcome.unlocked)
  for (const unlock of items.slice(0, MAX_UNLOCK_LINES)) lines.push(`${t('celebrate.unlocked')}: ${achievementName(t, unlock.ruleId)}`)
  const more = Math.max(0, items.length - MAX_UNLOCK_LINES) + folded
  if (more > 0) lines.push(t('celebrate.more', { n: more }))
  if (outcome.levelUp) lines.push(t('level.up', { name: levelName(t, outcome.levelUp.to) }))
  return lines
}
