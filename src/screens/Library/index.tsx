import { useLiveQuery } from 'dexie-react-hooks'
import { useDeferredValue, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useSearchParams } from 'react-router'
import { Icon } from '@/components/icons/Icon'
import { SetCard } from '@/components/SetCard'
import { TextCard } from '@/components/TextCard'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { Dialog } from '@/components/ui/Dialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { IconHalo } from '@/components/ui/IconHalo'
import { PageHeader } from '@/components/ui/PageHeader'
import { SearchField } from '@/components/ui/SearchField'
import { Segmented } from '@/components/ui/Segmented'
import { db } from '@/db/schema'
import { ACHIEVEMENT_RULES, buildTextMetrics, nextTextMilestone } from '@/domain/gamification'
import {
  isFiltered,
  isSaid,
  libraryFilterParams,
  matchesSaid,
  NO_FILTER,
  readLibraryFilter,
  type LibraryFilter,
  type SaidFilter,
  type SourceFilter,
} from '@/domain/text/libraryFilter'
import { rankBySearch, searchTerms } from '@/domain/text/librarySearch'
import { countNeeds, matchesNeed, NEED_AREAS, NEEDS_BY_AREA, needRank } from '@/domain/text/needs'
import { groupBySet, partsOfSet } from '@/domain/text/sets'
import { TEXT_TYPES } from '@/domain/types'
import { achievementName, textSearchIndex } from '@/i18n/dynamic'
import { useSavedSentences } from '@/hooks/useFavorites'
import { useLibrary, type LibraryEntry } from '@/hooks/useLibrary'
import { addRecentSearch, clearRecentSearches, useRecentSearches } from '@/lib/recentSearches'
import { useAppSettings } from '@/stores/settings'

/**
 * Keeps in-page jumps and focus clear of a bar stuck in the app bar's place: what it adds beyond the app bar joins the
 * page's scroll padding (`--sticky-extra`, read by `html { scroll-padding-top }`) while it is on screen.
 */
function useStickyExtra(bar: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = bar.current
    if (!element) return
    const root = document.documentElement
    const appBar = () => document.querySelector<HTMLElement>('.app-bar')?.offsetHeight ?? 0
    const observer = new ResizeObserver(() => root.style.setProperty('--sticky-extra', `${Math.max(0, element.offsetHeight - appBar())}px`))
    observer.observe(element)
    return () => {
      observer.disconnect()
      root.style.removeProperty('--sticky-extra')
    }
  }, [bar])
}

export default function Library() {
  const { t } = useTranslation()
  const app = useAppSettings()
  const location = useLocation()
  const entries = useLibrary(app.uiLang)
  const savedCount = useSavedSentences(app.uiLang)?.length ?? 0
  const recent = useRecentSearches(app.uiLang)
  // Texts used by a visible session belong to "Start here" (the morning affirmations, Psalm 91…).
  const inSessions = useLiveQuery(async () => {
    const templates = await db.sessionTemplates.toArray()
    return new Set(templates.filter((template) => !template.archived).flatMap((template) => template.items.map((item) => item.textId)))
  }, [])
  const [params, setParams] = useSearchParams()
  const filter = useMemo(() => readLibraryFilter(params), [params])
  const [filtersOpen, setFiltersOpen] = useState(false)
  const needsSection = useRef<HTMLElement>(null)
  const filtersBar = useRef<HTMLDivElement>(null)
  const results = useRef<HTMLElement>(null)
  useStickyExtra(filtersBar)
  /**
   * The filter as last written. The address changes at once, the screen a moment later (the router renders in a
   * transition): a chip pressed in between — right after the search box was emptied — must build on what was written,
   * not on the screen's older filter, or the old search comes back. Cleared once the screen catches up.
   */
  const written = useRef<URLSearchParams | null>(null)
  useEffect(() => {
    written.current = null
  }, [params])
  // Replacing the entry: typing in the search box must not fill the history.
  const update = (patch: Partial<LibraryFilter>) => {
    const next = libraryFilterParams({ ...readLibraryFilter(written.current ?? params), ...patch })
    written.current = next
    setParams(next, { replace: true })
  }

  // Titles, what a text is prayed for (in this language), tags and words, folded once per data change, not per keystroke.
  const searchIndexes = useMemo(
    () => new Map(entries?.map(({ text }) => [text.id, textSearchIndex(t, text)])),
    [entries, t],
  )
  // Ranked from a deferred query: the box answers every key, the list follows when there is time (DECISIONS #145).
  const query = useDeferredValue(filter.query)
  const terms = useMemo(() => searchTerms(query), [query])

  /** Every filter but the need and said-or-not. Best matches first while searching (DECISIONS #130). */
  const base = useMemo(() => {
    if (!entries) return []
    const kept = entries.filter(({ text, favorite }) => {
      if (!filter.showHidden && text.archived) return false
      if (filter.favorites && !favorite) return false
      if (filter.types.length && !filter.types.includes(text.type)) return false
      if (filter.source !== 'all' && text.source !== filter.source) return false
      if (filter.sets && !text.set) return false
      return true
    })
    return rankBySearch(kept, terms, ({ text }) => searchIndexes.get(text.id))
  }, [entries, filter, searchIndexes, terms])
  /** Every filter but the need: what the need chips count. */
  const candidates = useMemo(() => base.filter(({ stats }) => matchesSaid(stats, filter.said)), [base, filter.said])

  const counts = useMemo(() => countNeeds(candidates.map((entry) => entry.text)), [candidates])
  /** Every filter but said-or-not: what its two chips count (DECISIONS #152). */
  const saidCounts = useMemo(() => {
    const matching = base.filter(({ text }) => matchesNeed(text, filter))
    const said = matching.filter(({ stats }) => isSaid(stats)).length
    return { said, unsaid: matching.length - said }
  }, [base, filter])
  // Offered once something has been said: on a fresh library every text is "not yet said".
  const anySaid = entries?.some(({ stats }) => isSaid(stats)) ?? false
  const toggleSaid = (said: Exclude<SaidFilter, 'all'>) => update({ said: filter.said === said ? 'all' : said })
  /** The favourite texts in sight (DECISIONS #154); the chip shows once there is a star — on a text or a sentence. */
  const favoriteCount = useMemo(
    () => entries?.filter(({ text, favorite }) => favorite && (filter.showHidden || !text.archived)).length ?? 0,
    [entries, filter.showHidden],
  )
  const showFavorites = favoriteCount > 0 || savedCount > 0 || filter.favorites
  // Texts mainly for the chosen need first (DECISIONS #128); the hook already sorts by title, and the sort is stable.
  // While searching, the search order wins — the need only narrows.
  const filtered = useMemo(() => {
    const matching = candidates.filter(({ text }) => matchesNeed(text, filter))
    return terms.length ? matching : matching.sort((a, b) => needRank(a.text, filter) - needRank(b.text, filter))
  }, [candidates, filter, terms])

  const filtering = isFiltered(filter)
  /**
   * Unfiltered, the library opens with what a person uses — favourites first, then own texts, texts said before, texts
   * of their sessions.
   */
  const starters = useMemo(() => {
    if (filtering || !inSessions) return []
    const started = filtered.filter(
      ({ text, stats, favorite }) => favorite || text.source === 'user' || (stats?.repetitions ?? 0) > 0 || inSessions.has(text.id),
    )
    // A set is started as a whole: one part said brings its card up (DECISIONS #144).
    const ids = new Set(started.map(({ text }) => text.id))
    const sets = new Set(started.flatMap(({ text }) => (text.set ? [text.set.key] : [])))
    // Stable: within favourites and the rest the order stays by title.
    return filtered.filter(({ text }) => ids.has(text.id) || (text.set && sets.has(text.set.key))).sort((a, b) => Number(b.favorite) - Number(a.favorite))
  }, [filtering, filtered, inSessions])
  const rest = useMemo(() => {
    const ids = new Set(starters.map((entry) => entry.text.id))
    return filtered.filter((entry) => !ids.has(entry.text.id))
  }, [filtered, starters])

  // Only areas and needs that would show something; the chosen ones stay so they can be unchosen.
  const areas = NEED_AREAS.filter((area) => counts.areas.has(area) || area === filter.area)
  const needs = filter.area ? NEEDS_BY_AREA[filter.area].filter((need) => counts.needs.has(need) || need === filter.need) : []

  const loaded = entries !== undefined
  // A filter changed while the list was scrolled under the bar: the new list starts at its top, right under the bar.
  const search = params.toString()
  const firstSearch = useRef(search)
  useEffect(() => {
    if (search === firstSearch.current) return
    firstSearch.current = search
    const list = results.current
    const bar = filtersBar.current
    if (list && bar && list.getBoundingClientRect().top < bar.getBoundingClientRect().bottom) list.scrollIntoView({ block: 'start' })
  }, [search])
  // On phones the chip rows scroll sideways: bring the chosen chips into their row (not the page into view).
  useEffect(() => {
    for (const chip of needsSection.current?.querySelectorAll<HTMLElement>('[aria-pressed="true"]') ?? []) {
      const row = chip.parentElement
      if (!row) continue
      const left = chip.getBoundingClientRect().left - row.getBoundingClientRect().left
      if (left < 0 || left + chip.offsetWidth > row.clientWidth) row.scrollLeft += left - 20
    }
  }, [filter.area, filter.need, loaded])

  const toggleType = (type: (typeof TEXT_TYPES)[number]) =>
    update({ types: filter.types.includes(type) ? filter.types.filter((other) => other !== type) : [...filter.types, type] })
  /** Type, source and hidden live in the Filters sheet; its button says how many are set. */
  const sheetFilters = filter.types.length + (filter.source === 'all' ? 0 : 1) + (filter.showHidden ? 1 : 0)

  const hasAnyVisible = entries?.some((e) => !e.text.archived) ?? false
  /** Every listed part of each set, in order: a set's card counts and continues over all of them (DECISIONS #144). */
  const setParts = useMemo(() => {
    const listed = (entries ?? []).filter(({ text }) => text.set && (filter.showHidden || !text.archived))
    const keys = new Set(listed.map(({ text }) => text.set?.key ?? ''))
    return new Map([...keys].map((key) => [key, partsOfSet(listed.map((entry) => ({ ...entry, id: entry.text.id, set: entry.text.set })), key)]))
  }, [entries, filter.showHidden])
  const setCount = setParts.size
  const backTo = `${location.pathname}${location.search}`

  /** "12 more to Centurion" once a text has been said at least once (spec §11/3). */
  const milestoneOf = ({ stats, segmentCount }: LibraryEntry) => {
    if (!stats?.repetitions) return undefined
    const next = nextTextMilestone(buildTextMetrics(stats, segmentCount), ACHIEVEMENT_RULES)
    return next ? t('library.milestone', { remaining: next.remaining, name: achievementName(t, next.rule.id) }) : undefined
  }

  const clear = (
    <button
      type="button"
      onClick={() => setParams(libraryFilterParams(NO_FILTER), { replace: true })}
      className="-my-3 py-3 font-semibold text-primary underline-offset-4 hover:underline"
    >
      {t('library.clearFilters')}
    </button>
  )

  /** Texts as cards, the parts of a set gathered into one card where the first of them stands. */
  const list = (group: readonly LibraryEntry[], offset = 0) => (
    <ul className="space-y-3">
      {groupBySet(group, (entry) => entry.text.set).map((item, index) => (
        <li
          key={item.kind === 'set' ? `set:${item.set.key}` : item.item.text.id}
          className="animate-rise"
          style={{ animationDelay: `${Math.min(index + offset, 8) * 40}ms` }}
        >
          {item.kind === 'set' ? (
            <SetCard set={item.set} parts={setParts.get(item.set.key) ?? item.items} matching={item.items} narrowed={filtering} backTo={backTo} />
          ) : (
            <TextCard entry={item.item} footnote={milestoneOf(item.item)} backTo={backTo} />
          )}
        </li>
      ))}
    </ul>
  )

  return (
    <>
      <PageHeader
        rubric={t('library.rubric')}
        title={t('library.title')}
        actions={
          // Secondary: finding a prayer is this screen's work, and the one lit button is the one that matters (#161).
          <ButtonLink to="/library/new" size="sm" variant="secondary" icon="plus">
            {t('library.add')}
          </ButtonLink>
        }
      />

      {/* Search and filters stay in sight while the list scrolls (DECISIONS #153). Stuck, they take the app bar's place:
          on this top-level screen it only repeats the title, which the tab bar shows too. */}
      <div
        ref={filtersBar}
        className="library-filters sticky top-(--chrome-top) z-[21] -mx-5 space-y-2 px-5 pt-2 pb-1 sm:-mx-8 sm:px-8"
      >
        <SearchField
          value={filter.query}
          onChange={(query) => update({ query })}
          debounceMs={250}
          label={t('common.search')}
          placeholder={t('library.searchPlaceholder')}
          onCommit={(query) => addRecentSearch(app.uiLang, query)}
          recent={{ items: recent, label: t('library.recentSearches'), clearLabel: t('library.clearRecent'), onClear: () => clearRecentSearches(app.uiLang) }}
        />
        <div className="chip-row" role="group" aria-label={t('library.filterBar')}>
          <Chip pressed={sheetFilters > 0} onClick={() => setFiltersOpen(true)} aria-haspopup="dialog">
            <Icon name="sliders-horizontal" size={16} />
            {t('library.filters')}
            {sheetFilters > 0 && <span className="tabular text-xs">{sheetFilters}</span>}
          </Chip>
          {showFavorites && (
            <Chip pressed={filter.favorites} onClick={() => update({ favorites: !filter.favorites })}>
              <Icon name="star" size={16} />
              {t('favorites.chip')}
              <span className="tabular text-xs">{favoriteCount}</span>
            </Chip>
          )}
          {(anySaid || filter.said !== 'all') && (
            <>
              <Chip pressed={filter.said === 'said'} onClick={() => toggleSaid('said')}>
                <Icon name="check-circle" size={16} />
                {t('library.said')}
                <span className="tabular text-xs">{saidCounts.said}</span>
              </Chip>
              <Chip pressed={filter.said === 'unsaid'} onClick={() => toggleSaid('unsaid')}>
                <Icon name="circle-dashed" size={16} />
                {t('library.unsaid')}
                <span className="tabular text-xs">{saidCounts.unsaid}</span>
              </Chip>
            </>
          )}
          {setCount > 0 && (
            <Chip pressed={filter.sets} onClick={() => update({ sets: !filter.sets })}>
              <Icon name="stack" size={16} />
              {t('library.multiPart')}
              <span className="tabular text-xs">{setCount}</span>
            </Chip>
          )}
        </div>
      </div>

      <section ref={needsSection} data-tour="needs" aria-labelledby={areas.length > 0 ? 'needs-heading' : undefined} className="mt-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          {areas.length > 0 ? (
            <h2 id="needs-heading" className="font-serif text-xl font-semibold">
              {t('library.needsHeading')}
            </h2>
          ) : (
            <span />
          )}
          <div className="flex flex-wrap items-center gap-x-3">
            {/* The novenas (DECISIONS #182), the course (#163) and the Bible challenge: the ways through, beside the prayers. */}
            <Link to="/novenas" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full pr-1 text-sm font-semibold text-gold-ink">
              <IconHalo icon="church" size={32} iconSize={16} />
              {t('novena.libraryTitle')}
            </Link>
            {/* Prayer experiments (DECISIONS #188). */}
            <Link to="/experiments" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full pr-1 text-sm font-semibold text-gold-ink">
              <IconHalo icon="hourglass" size={32} iconSize={16} />
              {t('experiment.libraryTitle')}
            </Link>
            {/* The dream gallery (DECISIONS #189). */}
            <Link to="/dreams" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full pr-1 text-sm font-semibold text-gold-ink">
              <IconHalo icon="sparkle" size={32} iconSize={16} />
              {t('dreams.libraryTitle')}
            </Link>
            <Link to="/course" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full pr-1 text-sm font-semibold text-gold-ink">
              <IconHalo icon="book-open-text" size={32} iconSize={16} />
              {t('course.libraryTitle')}
            </Link>
            <Link to="/bible" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full pr-1 text-sm font-semibold text-gold-ink">
              <IconHalo icon="gospel" size={32} iconSize={16} />
              {t('bible.libraryTitle')}
            </Link>
          </div>
        </div>
        {areas.length > 0 && (
          <div className="chip-row" role="group" aria-label={t('library.filterArea')}>
            {areas.map((area) => (
              <Chip
                key={area}
                pressed={filter.area === area}
                onClick={() => update({ area: filter.area === area ? undefined : area, need: undefined })}
              >
                {t(`needs.areas.${area}`)}
                <span className="tabular text-xs">{counts.areas.get(area) ?? 0}</span>
              </Chip>
            ))}
          </div>
        )}
        {needs.length > 0 && (
          <div className="chip-row" role="group" aria-label={t('library.filterNeed')}>
            {needs.map((need) => (
              <Chip key={need} pressed={filter.need === need} onClick={() => update({ need: filter.need === need ? undefined : need })}>
                {t(`needs.items.${need}`)}
                <span className="tabular text-xs">{counts.needs.get(need) ?? 0}</span>
              </Chip>
            ))}
          </div>
        )}
      </section>

      {/* Opening a result is what makes a search worth remembering (DECISIONS #161). */}
      <section
        ref={results}
        className="mt-6"
        onClickCapture={(event) => {
          if (filter.query.trim() && (event.target as Element).closest('a')) addRecentSearch(app.uiLang, filter.query)
        }}
      >
        <p role="status" className="sr-only">
          {loaded && t('library.results', { count: filtered.length })}
        </p>
        {/* Among the favourites, the way to the saved sentences and the prayers put together from them. */}
        {filter.favorites && (
          <Link to="/library/sentences" className="card card-lift mb-4 flex items-center gap-4 p-4">
            <IconHalo icon="quotes" size={44} iconSize={22} />
            <span className="min-w-0 flex-1">
              <span className="block font-serif text-xl leading-tight font-semibold">
                {t('favorites.sentencesTitle')} <span className="tabular text-gold-ink">· {savedCount}</span>
              </span>
              <span className="mt-0.5 block text-sm text-ink-soft">{savedCount > 0 ? t('favorites.sentencesCardHint') : t('favorites.sentencesCardEmpty')}</span>
            </span>
            <Icon name="caret-right" size={20} className="shrink-0 text-ink-faint" />
          </Link>
        )}
        {entries === undefined ? null : !hasAnyVisible && !filter.showHidden && filter.source !== 'builtin' ? (
          <EmptyState
            title={t('library.emptyTitle')}
            body={t('library.emptyBody')}
            action={
              <ButtonLink to="/library/new" icon="plus">
                {t('library.add')}
              </ButtonLink>
            }
          />
        ) : filtered.length === 0 && filter.favorites && favoriteCount === 0 ? (
          <p className="py-6 text-center text-ink-soft">
            {t('favorites.emptyTexts')} {clear}
          </p>
        ) : filtered.length === 0 ? (
          <p className="py-10 text-center text-ink-soft">
            {t('library.noResults')} {filtering && clear}
          </p>
        ) : filtering ? (
          <>
            <p className="mb-3 flex items-baseline justify-between gap-4 text-sm text-ink-soft">
              <span className="tabular" aria-hidden>
                {t('library.results', { count: filtered.length })}
              </span>
              {clear}
            </p>
            {list(filtered)}
          </>
        ) : starters.length > 0 ? (
          <>
            <h2 className="rubric mb-3 text-sm">{t('library.startHere')}</h2>
            {list(starters)}
            <h2 className="rubric mt-8 mb-3 text-sm">{t('library.allTexts')}</h2>
            {list(rest, starters.length)}
          </>
        ) : (
          list(filtered)
        )}
      </section>

      <Dialog
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title={t('library.filters')}
        actions={
          <Button block onClick={() => setFiltersOpen(false)}>
            {t('library.showResults', { count: filtered.length })}
          </Button>
        }
      >
        <div className="mt-4 space-y-5">
          <div>
            <p className="mb-2 text-sm font-semibold text-ink-soft">{t('library.filterType')}</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t('library.filterType')}>
              {TEXT_TYPES.map((type) => (
                <Chip key={type} pressed={filter.types.includes(type)} onClick={() => toggleType(type)}>
                  {t(`textTypesPlural.${type}`)}
                </Chip>
              ))}
            </div>
          </div>
          <Segmented<SourceFilter>
            label={t('library.filterSource')}
            value={filter.source}
            onChange={(source) => update({ source })}
            options={[
              { value: 'all', label: t('library.sourceAll') },
              { value: 'builtin', label: t('library.sourceBuiltin') },
              { value: 'user', label: t('library.sourceUser') },
            ]}
          />
          <Chip pressed={filter.showHidden} onClick={() => update({ showHidden: !filter.showHidden })}>
            <Icon name="eye-slash" size={16} />
            {t('library.showHidden')}
          </Chip>
        </div>
      </Dialog>
    </>
  )
}
