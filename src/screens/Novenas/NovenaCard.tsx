import { useTranslation } from 'react-i18next'
import { novenaStanding, novenaState } from '@/domain/novena/progress'
import { useAppSettings } from '@/stores/settings'
import { NovenaRowLink } from './NovenaRowLink'
import { useNovenaIndex, useNovenaRows, useToday } from './useNovenas'

const SHOWN = 3

/** Today: the novenas under way, the day that is due one tap away (DECISIONS #182). Nothing while none is. */
export function NovenaCard({ className }: { className?: string }) {
  const { t } = useTranslation()
  const { uiLang } = useAppSettings()
  const today = useToday()
  const rows = useNovenaRows()
  const { data: entries } = useNovenaIndex(uiLang, !!rows?.some((row) => row.days.length > 0))
  const active = (rows ?? [])
    .flatMap((row) => {
      const entry = entries?.find(({ id }) => id === row.novenaId)
      return entry && novenaState(row, entry.days, today) === 'active' ? [{ entry, standing: novenaStanding(row, entry.days, today) }] : []
    })
    // What is still to be prayed today comes first.
    .sort((a, b) => Number(a.standing.today) - Number(b.standing.today))
    .slice(0, SHOWN)
  if (active.length === 0) return null
  return (
    <section className={className} aria-labelledby="today-novena">
      <h2 id="today-novena" className="mb-3 text-2xl font-semibold">
        {t('novena.todayHeading')}
      </h2>
      <ul className="space-y-3">
        {active.map(({ entry, standing }) => (
          <li key={entry.id}>
            <NovenaRowLink
              entry={entry}
              icon={standing.today ? 'check' : 'hands-praying'}
              detail={standing.today ? t('novena.prayedToday', { day: standing.day, total: entry.days }) : t('novena.dayOf', { day: standing.day, total: entry.days })}
              progress={{ done: standing.done, label: t('novena.progress', { done: standing.done, total: entry.days }) }}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}
