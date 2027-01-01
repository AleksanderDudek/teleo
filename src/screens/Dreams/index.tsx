import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { IntentionCard } from '@/components/intention/IntentionCard'
import { ButtonLink } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { galleryOrder, type IntentionFilter } from '@/domain/intention/rules'
import { useIntentions } from '@/hooks/useIntentions'

const FILTERS: readonly IntentionFilter[] = ['all', 'waiting', 'answered']

/** The dream gallery (DECISIONS #189): every intention one keeps before God, in words and photographs. */
export default function Dreams() {
  const { t } = useTranslation()
  const intentions = useIntentions()
  const [filter, setFilter] = useState<IntentionFilter>('all')
  if (!intentions) return null
  const anyAnswered = intentions.some((intention) => intention.answeredAt !== undefined)
  const shown = galleryOrder(intentions, anyAnswered ? filter : 'all')

  return (
    <>
      <PageHeader
        backTo="/library"
        title={t('dreams.title')}
        actions={
          intentions.length > 0 ? (
            <ButtonLink to="/dreams/new" variant="secondary" size="sm" icon="plus">
              {t('dreams.new')}
            </ButtonLink>
          ) : undefined
        }
      />
      <p className="mt-2 max-w-prose text-ink-soft">{t('dreams.intro')}</p>

      {intentions.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title={t('dreams.emptyTitle')}
            body={t('dreams.emptyBody')}
            action={
              <ButtonLink to="/dreams/new" icon="plus">
                {t('dreams.new')}
              </ButtonLink>
            }
          />
        </div>
      ) : (
        <>
          {anyAnswered && (
            <div className="mt-5 flex flex-wrap gap-2">
              {FILTERS.map((value) => (
                <Chip key={value} pressed={filter === value} onClick={() => setFilter(value)}>
                  {t(`dreams.filter.${value}`)}
                </Chip>
              ))}
            </div>
          )}
          {shown.length === 0 && <p className="mt-6 text-ink-soft">{t('dreams.noneHere')}</p>}
          <ul data-testid="dream-gallery" className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {shown.map((intention) => (
              <li key={intention.id}>
                <Link to={`/dreams/${intention.id}`} className="card card-lift block h-full overflow-hidden">
                  <IntentionCard intention={intention} />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}
