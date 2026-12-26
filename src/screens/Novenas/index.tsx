import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { PageHeader } from '@/components/ui/PageHeader'
import { SearchField } from '@/components/ui/SearchField'
import { upcomingNovenas } from '@/domain/novena/calendar'
import { novenaStanding, novenaState } from '@/domain/novena/progress'
import { indexForSearch, rankBySearch, searchTerms } from '@/domain/text/librarySearch'
import { sentenceCase } from '@/lib/sentenceCase'
import { useAppSettings } from '@/stores/settings'
import { NovenaRowLink } from './NovenaRowLink'
import { useNovenaIndex, useNovenaRows, useToday } from './useNovenas'

const PAGE = 40
const SOON_SHOWN = 6

/** All novenas (DECISIONS #182): those under way, those beginning in the next two weeks, then every one of them. */
export default function Novenas() {
  const { t } = useTranslation()
  const { uiLang } = useAppSettings()
  const today = useToday()
  const { data: entries, error } = useNovenaIndex(uiLang)
  const rows = useNovenaRows()
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(PAGE)

  const searchable = useMemo(
    () => new Map(entries?.map((entry) => [entry.id, indexForSearch({ title: entry.title, labels: [entry.patron ?? ''], tags: [], body: '' })])),
    [entries],
  )
  const terms = searchTerms(query)
  const found = entries && (terms.length > 0 ? rankBySearch(entries, terms, (entry) => searchable.get(entry.id)) : entries)
  const byId = new Map(entries?.map((entry) => [entry.id, entry]))
  const underWay = (rows ?? [])
    .flatMap((row) => {
      const entry = byId.get(row.novenaId)
      return entry && novenaState(row, entry.days, today) !== 'idle' ? [{ entry, row, standing: novenaStanding(row, entry.days, today) }] : []
    })
    .sort((a, b) => b.row.updatedAt - a.row.updatedAt)
  const underWayIds = new Set(underWay.map(({ entry }) => entry.id))
  const soon = entries ? upcomingNovenas(entries, today).filter(({ entry }) => !underWayIds.has(entry.id)).slice(0, SOON_SHOWN) : []
  const browsing = terms.length === 0

  return (
    <>
      <PageHeader backTo="/library" rubric={t('novena.rubric')} title={t('novena.title')} subtitle={t('novena.lead')} />
      {error && <p className="mt-2 rounded-2xl bg-bad-soft px-4 py-3 text-bad">{t('novena.loadError')}</p>}

      <SearchField
        value={query}
        onChange={(next) => {
          setQuery(next)
          setShown(PAGE)
        }}
        debounceMs={150}
        label={t('novena.search')}
        placeholder={t('novena.searchPlaceholder')}
      />

      {browsing && underWay.length > 0 && (
        <section className="mt-8" aria-labelledby="novenas-active">
          <h2 id="novenas-active" className="mb-3 text-2xl font-semibold">
            {t('novena.activeHeading')}
          </h2>
          <ul className="space-y-3">
            {underWay.map(({ entry, standing }) => (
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
      )}

      {browsing && soon.length > 0 && (
        <section className="mt-8" aria-labelledby="novenas-soon">
          <h2 id="novenas-soon" className="text-2xl font-semibold">
            {t('novena.soonHeading')}
          </h2>
          <p className="mt-1 mb-3 text-sm text-ink-soft">{t('novena.soonHint')}</p>
          <ul className="space-y-3">
            {soon.map(({ entry, inDays }) => (
              <li key={entry.id}>
                <NovenaRowLink entry={entry} icon="calendar-blank" detail={inDays === 0 ? t('novena.startsToday') : t('novena.startsIn', { count: inDays })} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {found && (
        <section className="mt-8" aria-labelledby="novenas-all">
          <h2 id="novenas-all" className="mb-3 flex items-baseline justify-between gap-3 text-2xl font-semibold">
            {browsing ? t('novena.allHeading') : t('novena.foundHeading')}
            <span className="tabular text-sm font-semibold text-ink-soft">{found.length}</span>
          </h2>
          {found.length === 0 && <p className="text-ink-soft">{t('novena.noneFound')}</p>}
          <ul className="space-y-3">
            {found.slice(0, shown).map((entry) => (
              <li key={entry.id}>
                <NovenaRowLink entry={entry} detail={entry.patron && sentenceCase(entry.patron)} />
              </li>
            ))}
          </ul>
          {found.length > shown && (
            <Button variant="secondary" block className="mt-4" onClick={() => setShown((count) => count + PAGE)}>
              {t('novena.showMore')}
            </Button>
          )}
        </section>
      )}
    </>
  )
}
