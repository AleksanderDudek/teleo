import { useTranslation } from 'react-i18next'
import { AchievementBadge } from '@/components/AchievementBadge'
import { ProgressBar } from '@/components/ui/Progress'
import { ACHIEVEMENT_RULES, milestoneTrack } from '@/domain/gamification'
import { cn } from '@/lib/cn'

/** The next sentence milestone and the step to it, in one line (DECISIONS #165): a goal in sight after a session. */
export function NextMilestone({ sentences, className }: { sentences: number; className?: string }) {
  const { t } = useTranslation()
  const { next, from } = milestoneTrack(ACHIEVEMENT_RULES, sentences)
  if (!next) return null
  const label = t('summary.nextMilestone', { target: next.threshold })
  return (
    <div className={cn('card flex items-center gap-3 p-3 text-left', className)}>
      <AchievementBadge tier={next.tier} locked className="size-9 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{label}</p>
        <ProgressBar value={sentences - from} max={next.threshold - from} label={label} tone="gold" className="mt-1.5 h-1.5" />
      </div>
      <span className="tabular shrink-0 text-xs text-ink-soft">{t('progress.milestoneLeft', { count: next.threshold - sentences })}</span>
    </div>
  )
}
