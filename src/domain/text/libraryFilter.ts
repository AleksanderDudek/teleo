import { TEXT_TYPES, type TextType } from '@/domain/types'
import { parseNeedFilter, type NeedArea, type NeedId } from './needs'

export type SourceFilter = 'all' | 'builtin' | 'user'
/** Texts said in full at least once, or not yet (DECISIONS #152). */
export type SaidFilter = 'all' | 'said' | 'unsaid'

/**
 * What the library shows. It lives in the URL (`/library?area=health&need=sleep&type=prayer&sets=1&said=no&fav=1&q=…`), so the way back
 * from a text returns to the same list and a need on a text page is a plain link (DECISIONS #125).
 */
export interface LibraryFilter {
  /** As typed (not trimmed: the search box is bound to it). */
  query: string
  types: readonly TextType[]
  source: SourceFilter
  showHidden: boolean
  /** Only prayers split into parts (DECISIONS #144). */
  sets: boolean
  said: SaidFilter
  /** Only the texts starred as favourites (DECISIONS #154). */
  favorites: boolean
  area?: NeedArea
  need?: NeedId
}

export const NO_FILTER: LibraryFilter = { query: '', types: [], source: 'all', showHidden: false, sets: false, said: 'all', favorites: false }

const isTextType = (value: string): value is TextType => (TEXT_TYPES as readonly string[]).includes(value)

/** Reads the filter from search params; values this version does not know are dropped. */
export function readLibraryFilter(params: URLSearchParams): LibraryFilter {
  const source = params.get('source')
  const said = params.get('said')
  return {
    query: params.get('q') ?? '',
    types: [...new Set(params.getAll('type').filter(isTextType))],
    source: source === 'builtin' || source === 'user' ? source : 'all',
    showHidden: params.get('hidden') === '1',
    sets: params.get('sets') === '1',
    said: said === 'yes' ? 'said' : said === 'no' ? 'unsaid' : 'all',
    favorites: params.get('fav') === '1',
    ...parseNeedFilter(params.get('area'), params.get('need')),
  }
}

/** The search params of a filter; defaults are left out, so the plain library stays `/library`. */
export function libraryFilterParams(filter: LibraryFilter): URLSearchParams {
  const params = new URLSearchParams()
  if (filter.query) params.set('q', filter.query)
  if (filter.area) params.set('area', filter.area)
  if (filter.need) params.set('need', filter.need)
  for (const type of filter.types) params.append('type', type)
  if (filter.source !== 'all') params.set('source', filter.source)
  if (filter.showHidden) params.set('hidden', '1')
  if (filter.sets) params.set('sets', '1')
  if (filter.said !== 'all') params.set('said', filter.said === 'said' ? 'yes' : 'no')
  if (filter.favorites) params.set('fav', '1')
  return params
}

/**
 * A text is said once it has been gone through in full: the count on its card, the check on a part of a set. Begun and
 * left halfway is not yet said.
 */
export const isSaid = (stats?: { repetitions: number }): boolean => (stats?.repetitions ?? 0) > 0

export const matchesSaid = (stats: { repetitions: number } | undefined, said: SaidFilter): boolean =>
  said === 'all' || isSaid(stats) === (said === 'said')

/** Whether anything narrows the list (the results line then offers to clear it). */
export const isFiltered = (filter: LibraryFilter): boolean => libraryFilterParams(filter).toString() !== ''

/**
 * Where a text page's back arrow goes: the filtered library or the saved sentences it was opened from (link state),
 * else the library.
 */
export function libraryBackTo(state: unknown): string {
  const backTo = typeof state === 'object' && state !== null ? (state as { backTo?: unknown }).backTo : undefined
  return typeof backTo === 'string' && /^\/library(\/sentences)?(\?|$)/.test(backTo) ? backTo : '/library'
}
