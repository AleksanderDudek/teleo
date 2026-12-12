import { describe, expect, it } from 'vitest'
import { parseRecentSearches, rememberSearch, RECENT_SEARCHES } from './recentSearches'

describe('recent library searches (DECISIONS #161)', () => {
  it('puts the newest first, trimmed and with single spaces', () => {
    expect(rememberSearch(['fear'], '  debt   and money ')).toEqual(['debt and money', 'fear'])
  })

  it('moves a search made again to the front, ignoring case', () => {
    expect(rememberSearch(['fear', 'Debt', 'sleep'], 'debt')).toEqual(['debt', 'fear', 'sleep'])
  })

  it('keeps five at most', () => {
    expect(rememberSearch(['a1', 'b2', 'c3', 'd4', 'e5'], 'f6')).toEqual(['f6', 'a1', 'b2', 'c3', 'd4'])
    expect(RECENT_SEARCHES).toBe(5)
  })

  it('ignores a search shorter than two letters or longer than sixty', () => {
    expect(rememberSearch(['fear'], 'a')).toEqual(['fear'])
    expect(rememberSearch(['fear'], 'x'.repeat(61))).toEqual(['fear'])
  })

  it('reads back only a list of short strings', () => {
    expect(parseRecentSearches('["fear","debt"]')).toEqual(['fear', 'debt'])
    expect(parseRecentSearches(null)).toEqual([])
    expect(parseRecentSearches('not json')).toEqual([])
    expect(parseRecentSearches('{"a":1}')).toEqual([])
    expect(parseRecentSearches('["fear",3,"x"]')).toEqual(['fear'])
    expect(parseRecentSearches(JSON.stringify(['a1', 'b2', 'c3', 'd4', 'e5', 'f6']))).toHaveLength(5)
  })
})
