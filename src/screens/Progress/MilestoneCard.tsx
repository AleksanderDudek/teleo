import { useTranslation } from 'react-i18next'
import { AchievementBadge } from '@/components/AchievementBadge'
import { ProgressBar } from '@/components/ui/Progress'
import type { AchievementRow } from '@/db/types'
import { ACHIEVEMENT_RULES, milestoneTrack } from '@/domain/gamification'
import { achievementName, achievementQuip, tierName } from '@/i18n/dynamic'

/**
 * The sentence milestones as one card (DECISIONS #165): a rung every 50 sentences would be thousands of rows, so the
 * card shows only the next rung, the step to it and the last one reached.
 */
export function MilestoneCard({ sentences, unlocked }: { sentences: number; unlocked: ReadonlyMap<string, AchievementRow> }) {
  const { t } = useTranslation()
  const track = milestoneTrack(ACHIEVEMENT_RULES, sentences)
  const { next, last } = track
  return (
    <section aria-labelledby="ach-milestones" className="card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 id="ach-milestones" className="text-xl font-semibold">
          {t('progress.milestonesHeading')}
        </h3>
        <span className="tabular text-sm text-ink-soft">{t('progress.milestonesReached', { count: track.reached, total: track.rungs })}</span>
      </div>
      <p className="text-sm text-ink-soft">{t('progress.milestonesSaid', { count: sentences })}</p>
      {next ? (
        <div className="mt-3 flex items-start gap-3">
          <AchievementBadge tier={next.tier} locked className="size-11 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-serif text-lg leading-tight font-semibold text-ink-soft">
              {achievementName(t, next.id)}
              <span className="ml-2 align-middle font-sans text-xs font-semibold text-gold-ink">{tierName(t, next.tier)}</span>
            </p>
            <ProgressBar value={sentences - track.from} max={next.threshold - track.from} label={achievementName(t, next.id)} tone="gold" className="mt-2 h-1.5" />
            <p className="tabular mt-1 text-xs text-ink-soft">{t('progress.milestoneLeft', { count: next.threshold - sentences })}</p>
          </div>
        </div>
      ) : (
        <p className="mt-3 font-serif text-lg font-semibold">{t('progress.milestonesDone')}</p>
      )}
      {last && (
        <div className="mt-3 flex items-start gap-3 border-t border-line pt-3">
          <AchievementBadge tier={last.tier} className="size-8 shrink-0" />
          <p className="min-w-0 text-sm">
            <span className="font-semibold">{t('progress.milestoneLatest', { name: achievementName(t, last.id) })}</span>
            {unlocked.has(last.id) && <span className="block font-serif text-ink italic">{achievementQuip(t, last.id)}</span>}
          </p>
        </div>
      )}
    </section>
  )
}
