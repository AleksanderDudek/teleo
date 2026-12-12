import { afterEach, describe, expect, it } from 'vitest'
import { addRecentSearch, clearAllRecentSearches, clearRecentSearches, recentSearches } from './recentSearches'

describe('recent searches on this device (DECISIONS #161)', () => {
  afterEach(() => localStorage.clear())

  it('keeps one list per language, newest first, the same object while unchanged', () => {
    addRecentSearch('en', 'fear')
    addRecentSearch('en', 'debt')
    addRecentSearch('pl', 'lęk')
    expect(recentSearches('en')).toEqual(['debt', 'fear'])
    expect(recentSearches('pl')).toEqual(['lęk'])
    expect(recentSearches('en')).toBe(recentSearches('en'))
  })

  it('clears one language, or every language with all data', () => {
    addRecentSearch('en', 'fear')
    addRecentSearch('pl', 'lęk')
    localStorage.setItem('teleo.other', 'kept')
    clearRecentSearches('en')
    expect(recentSearches('en')).toEqual([])
    expect(recentSearches('pl')).toEqual(['lęk'])
    clearAllRecentSearches()
    expect(recentSearches('pl')).toEqual([])
    expect(localStorage.getItem('teleo.other')).toBe('kept')
  })
})
