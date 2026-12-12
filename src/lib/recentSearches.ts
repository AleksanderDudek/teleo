import { useSyncExternalStore } from 'react'
import { parseRecentSearches, rememberSearch } from '@/domain/text/recentSearches'
import type { Lang } from '@/domain/types'

/*
 * Recent library searches, one list per interface language (DECISIONS #161). Kept on this device only: not in the
 * database, so never in a backup; *Delete all data* removes them too (`clearAllRecentSearches`).
 */

const PREFIX = 'teleo.recentSearches.'
const EMPTY: readonly string[] = []
const listeners = new Set<() => void>()
/** Last raw value read per key, with its parsed list: the snapshot stays the same object while nothing changes. */
const snapshots = new Map<string, { raw: string | null; list: readonly string[] }>()

const deviceStorage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null // storage blocked (private mode in some browsers)
  }
}

const notify = () => listeners.forEach((listener) => listener())

export function recentSearches(lang: Lang): readonly string[] {
  const storage = deviceStorage()
  if (!storage) return EMPTY
  const key = PREFIX + lang
  const raw = storage.getItem(key)
  const cached = snapshots.get(key)
  if (cached && cached.raw === raw) return cached.list
  const list = raw === null ? EMPTY : parseRecentSearches(raw)
  snapshots.set(key, { raw, list })
  return list
}

export function addRecentSearch(lang: Lang, query: string): void {
  const storage = deviceStorage()
  if (!storage) return
  const next = rememberSearch(recentSearches(lang), query)
  try {
    storage.setItem(PREFIX + lang, JSON.stringify(next))
  } catch {
    return // quota or blocked storage: nothing to remember
  }
  notify()
}

export function clearRecentSearches(lang: Lang): void {
  deviceStorage()?.removeItem(PREFIX + lang)
  notify()
}

/** Every language's list: part of deleting all data. */
export function clearAllRecentSearches(): void {
  const storage = deviceStorage()
  if (!storage) return
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter((key): key is string => key?.startsWith(PREFIX) ?? false)
  for (const key of keys) storage.removeItem(key)
  notify()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useRecentSearches(lang: Lang): readonly string[] {
  return useSyncExternalStore(
    subscribe,
    () => recentSearches(lang),
    () => EMPTY,
  )
}
