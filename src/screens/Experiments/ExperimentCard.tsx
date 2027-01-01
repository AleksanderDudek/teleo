import { useTranslation } from 'react-i18next'
import { experimentStanding } from '@/domain/experiment/rules'
import { useToday } from '@/screens/Novenas/useNovenas'
import { useAppSettings } from '@/stores/settings'
import { ExperimentRowLink } from './ExperimentRowLink'
import { useExperiments } from './useExperiments'

const SHOWN = 3

/** Today: the experiments under way, what is still to be prayed first (DECISIONS #188). Nothing while none is. */
export function ExperimentCard({ className }: { className?: string }) {
  const { t } = useTranslation()
  const { uiLang } = useAppSettings()
  const today = useToday()
  const active = (useExperiments(uiLang) ?? [])
    .map((row) => ({ row, standing: experimentStanding(row, today) }))
    .filter(({ standing }) => standing.state === 'active')
    .sort((a, b) => Number(a.standing.prayedToday) - Number(b.standing.prayedToday))
    .slice(0, SHOWN)
  if (active.length === 0) return null
  return (
    <section className={className} aria-labelledby="today-experiments">
      <h2 id="today-experiments" className="mb-3 text-2xl font-semibold">
        {t('experiment.todayHeading')}
      </h2>
      <ul className="space-y-3">
        {active.map(({ row }) => (
          <li key={row.id}>
            <ExperimentRowLink row={row} today={today} />
          </li>
        ))}
      </ul>
    </section>
  )
}
