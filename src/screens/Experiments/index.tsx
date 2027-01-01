import { useTranslation } from 'react-i18next'
import { ButtonLink } from '@/components/ui/Button'
import { PageHeader } from '@/components/ui/PageHeader'
import { experimentStanding } from '@/domain/experiment/rules'
import { useToday } from '@/screens/Novenas/useNovenas'
import { useAppSettings } from '@/stores/settings'
import { ExperimentRowLink } from './ExperimentRowLink'
import { useExperiments } from './useExperiments'

/** Prayer experiments (DECISIONS #188): those under way, then the finished ones. */
export default function Experiments() {
  const { t } = useTranslation()
  const { uiLang } = useAppSettings()
  const today = useToday()
  const rows = useExperiments(uiLang)
  if (!rows) return null
  const active = rows.filter((row) => experimentStanding(row, today).state === 'active')
  const over = rows.filter((row) => experimentStanding(row, today).state !== 'active')

  return (
    <>
      <PageHeader
        backTo="/library"
        title={t('experiment.title')}
        actions={
          rows.length > 0 ? (
            <ButtonLink to="/experiments/new" variant="secondary" size="sm" icon="plus">
              {t('experiment.new')}
            </ButtonLink>
          ) : undefined
        }
      />
      <p className="mt-2 max-w-prose text-ink-soft">{t('experiment.intro')}</p>
      <ButtonLink to="/dreams" variant="ghost" icon="sparkle" className="mt-1 -ml-3">
        {t('dreams.title')}
      </ButtonLink>

      {rows.length === 0 && (
        <ButtonLink to="/experiments/new" size="hero" block icon="plus" className="mt-6">
          {t('experiment.new')}
        </ButtonLink>
      )}
      {active.length > 0 && (
        <ul className="mt-6 space-y-3">
          {active.map((row) => (
            <li key={row.id}>
              <ExperimentRowLink row={row} today={today} />
            </li>
          ))}
        </ul>
      )}
      {over.length > 0 && (
        <section className="mt-8" aria-labelledby="experiments-over">
          <h2 id="experiments-over" className="mb-3 text-2xl font-semibold">
            {t('experiment.finishedHeading')}
          </h2>
          <ul className="space-y-3">
            {over.map((row) => (
              <li key={row.id}>
                <ExperimentRowLink row={row} today={today} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
