/*
 * Recent library searches (DECISIONS #161): recognition over recall — a search made before is a tap away. Pure rules;
 * the list itself lives on this device only (`src/lib/recentSearches.ts`).
 */

export const RECENT_SEARCHES = 5
const MIN_LENGTH = 2
const MAX_LENGTH = 60

const normalise = (query: string) => query.trim().replace(/\s+/g, ' ')
const usable = (query: string) => query.length >= MIN_LENGTH && query.length <= MAX_LENGTH

/** `list` with `query` in front (once, case ignored), at most five; a query too short or too long changes nothing. */
export function rememberSearch(list: readonly string[], query: string): string[] {
  const search = normalise(query)
  if (!usable(search)) return [...list]
  const key = search.toLocaleLowerCase()
  return [search, ...list.filter((item) => item.toLocaleLowerCase() !== key)].slice(0, RECENT_SEARCHES)
}

/** The stored list, strictly: anything but strings of a usable length is dropped. */
export function parseRecentSearches(raw: string | null): string[] {
  if (!raw) return []
  try {
    const value: unknown = JSON.parse(raw)
    if (!Array.isArray(value)) return []
    return value
      .filter((item): item is string => typeof item === 'string')
      .map(normalise)
      .filter(usable)
      .slice(0, RECENT_SEARCHES)
  } catch {
    return []
  }
}
