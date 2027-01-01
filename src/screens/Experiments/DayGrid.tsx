import { useTranslation } from 'react-i18next'
import type { DayMark } from '@/domain/experiment/rules'
import { cn } from '@/lib/cn'

const MARK: Record<DayMark, string> = {
  prayed: 'border-gold bg-gold-soft text-gold-ink',
  missed: 'border-line-strong bg-sunk text-ink-faint',
  today: 'border-primary text-primary ring-2 ring-primary/30',
  ahead: 'border-line text-ink-faint',
}

/** Every day of the period as a small numbered cell: prayed, missed, today, ahead. */
export function DayGrid({ marks, className }: { marks: DayMark[]; className?: string }) {
  const { t } = useTranslation()
  return (
    <ol aria-label={t('experiment.grid')} data-testid="experiment-grid" className={cn('grid grid-cols-[repeat(auto-fill,minmax(2rem,1fr))] gap-1.5', className)}>
      {marks.map((mark, index) => (
        <li
          key={index}
          data-mark={mark}
          aria-label={`${t('experiment.dayNumber', { day: index + 1 })}${mark === 'prayed' ? `, ${t('experiment.dayPrayed')}` : mark === 'missed' ? `, ${t('experiment.dayMissed')}` : ''}`}
          className={cn('tabular flex aspect-square items-center justify-center rounded-lg border text-xs font-semibold', MARK[mark])}
        >
          <span aria-hidden>{index + 1}</span>
        </li>
      ))}
    </ol>
  )
}
