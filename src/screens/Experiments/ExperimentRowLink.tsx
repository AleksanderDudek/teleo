import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Icon } from '@/components/icons/Icon'
import { IconHalo } from '@/components/ui/IconHalo'
import { ProgressBar } from '@/components/ui/Progress'
import type { ExperimentRow } from '@/db/types'
import { experimentStanding } from '@/domain/experiment/rules'
import type { DayKey } from '@/domain/types'

/** An experiment as a card that opens it: where it stands today. */
export function ExperimentRowLink({ row, today }: { row: ExperimentRow; today: DayKey }) {
  const { t } = useTranslation()
  const standing = experimentStanding(row, today)
  const detail =
    standing.state === 'finished'
      ? t('experiment.finished', { done: standing.prayed, total: row.days })
      : standing.state === 'stopped'
        ? t('experiment.stopped', { done: standing.prayed })
        : standing.prayedToday
          ? t('experiment.prayedToday', { day: standing.day, total: row.days })
          : t('experiment.dayOf', { day: standing.day, total: row.days })
  return (
    <Link to={`/experiments/${row.id}`} className="card card-lift flex min-h-14 items-center gap-4 p-4">
      <IconHalo icon={standing.prayedToday ? 'check' : 'hourglass'} size={44} iconSize={22} />
      <span className="min-w-0 flex-1">
        <span className="block font-serif text-lg leading-snug font-semibold">{row.title}</span>
        {row.intention && <span className="line-clamp-1 text-sm text-ink">{row.intention}</span>}
        <span className="line-clamp-2 text-sm text-ink-soft">{detail}</span>
        <ProgressBar className="mt-2 h-1.5" tone="gold" value={standing.prayed} max={row.days} label={t('experiment.progress', { done: standing.prayed, total: row.days })} />
      </span>
      <Icon name="caret-right" size={20} className="shrink-0 text-ink-faint" />
    </Link>
  )
}
