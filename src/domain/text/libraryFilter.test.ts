import { describe, expect, it } from 'vitest'
import { isFiltered, isSaid, libraryBackTo, libraryFilterParams, matchesSaid, NO_FILTER, readLibraryFilter } from './libraryFilter'

const read = (search: string) => readLibraryFilter(new URLSearchParams(search))

describe('library filter in the URL', () => {
  it('reads an empty search as no filter, and writes no filter as an empty search', () => {
    expect(read('')).toEqual(NO_FILTER)
    expect(libraryFilterParams(NO_FILTER).toString()).toBe('')
    expect(isFiltered(NO_FILTER)).toBe(false)
  })

  it('round-trips every filter', () => {
    const filter = {
      query: 'pokój ',
      types: ['prayer', 'text'] as const,
      source: 'builtin' as const,
      showHidden: true,
      sets: true,
      said: 'unsaid' as const,
      favorites: true,
      area: 'health' as const,
      need: 'sleep' as const,
    }
    expect(read(libraryFilterParams(filter).toString())).toEqual(filter)
    expect(isFiltered(filter)).toBe(true)
  })

  it('takes the area from the need and drops what it does not know', () => {
    expect(read('need=sleep')).toMatchObject({ area: 'health', need: 'sleep' })
    expect(read('type=psalm&type=prayer&type=prayer&source=everyone&hidden=yes&area=nowhere')).toEqual({
      ...NO_FILTER,
      types: ['prayer'],
    })
  })

  it('counts a need alone as a filter', () => {
    expect(isFiltered(read('area=family'))).toBe(true)
  })

  it('lists only prayers in parts with sets=1 (DECISIONS #144)', () => {
    expect(read('sets=1')).toEqual({ ...NO_FILTER, sets: true })
    expect(read('sets=yes').sets).toBe(false)
    expect(libraryFilterParams({ ...NO_FILTER, sets: true }).toString()).toBe('sets=1')
  })

  it('lists the texts said or not yet said with said=yes and said=no (DECISIONS #152)', () => {
    expect(read('said=yes')).toEqual({ ...NO_FILTER, said: 'said' })
    expect(read('said=no')).toEqual({ ...NO_FILTER, said: 'unsaid' })
    expect(read('said=maybe').said).toBe('all')
    expect(libraryFilterParams({ ...NO_FILTER, said: 'said' }).toString()).toBe('said=yes')
    expect(libraryFilterParams({ ...NO_FILTER, said: 'unsaid' }).toString()).toBe('said=no')
    expect(isFiltered(read('said=no'))).toBe(true)
  })

  it('lists only the favourite texts with fav=1 (DECISIONS #154)', () => {
    expect(read('fav=1')).toEqual({ ...NO_FILTER, favorites: true })
    expect(read('fav=yes').favorites).toBe(false)
    expect(libraryFilterParams({ ...NO_FILTER, favorites: true }).toString()).toBe('fav=1')
  })
})

describe('said or not yet said', () => {
  it('a text is said once it has been gone through in full', () => {
    expect(isSaid(undefined)).toBe(false)
    expect(isSaid({ repetitions: 0 })).toBe(false)
    expect(isSaid({ repetitions: 1 })).toBe(true)
  })

  it('keeps every text without the filter, else only the said or the not yet said', () => {
    const never = undefined
    const begun = { repetitions: 0 }
    const said = { repetitions: 3 }
    expect([never, begun, said].map((stats) => matchesSaid(stats, 'all'))).toEqual([true, true, true])
    expect([never, begun, said].map((stats) => matchesSaid(stats, 'said'))).toEqual([false, false, true])
    expect([never, begun, said].map((stats) => matchesSaid(stats, 'unsaid'))).toEqual([true, true, false])
  })
})

describe('libraryBackTo', () => {
  it('returns to the filtered library a text was opened from, and to the library otherwise', () => {
    expect(libraryBackTo({ backTo: '/library?area=health&need=sleep' })).toBe('/library?area=health&need=sleep')
    expect(libraryBackTo({ backTo: '/library' })).toBe('/library')
    expect(libraryBackTo({ backTo: '/settings' })).toBe('/library')
    expect(libraryBackTo({ backTo: '/library-of-alexandria' })).toBe('/library')
    expect(libraryBackTo(null)).toBe('/library')
    expect(libraryBackTo('x')).toBe('/library')
  })

  it('returns to the saved sentences a text was opened from (DECISIONS #154), and not to another page of the library', () => {
    expect(libraryBackTo({ backTo: '/library/sentences' })).toBe('/library/sentences')
    expect(libraryBackTo({ backTo: '/library/new' })).toBe('/library')
    expect(libraryBackTo({ backTo: '/library/sentences-x' })).toBe('/library')
  })
})
