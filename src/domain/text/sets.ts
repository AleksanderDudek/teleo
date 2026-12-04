import type { TextSet } from '@/domain/types'

/*
 * Prayers split into parts for their size (DECISIONS #144): each part carries its set — a key shared by the parts, the
 * set's name, its number and how many there are. Pure module.
 */

interface WithSet {
  id: string
  set?: TextSet
}

const byPart = <T extends WithSet>(a: T, b: T) => (a.set?.part ?? 0) - (b.set?.part ?? 0)

/** The parts of the set `key` among `texts`, in part order. */
export function partsOfSet<T extends WithSet>(texts: readonly T[], key: string): T[] {
  return texts.filter((text) => text.set?.key === key).sort(byPart)
}

/** Every part of a text's set, and the parts right before and after it; null for a text outside a set. */
export function setNeighbours<T extends WithSet>(text: T, texts: readonly T[]): { parts: T[]; previous?: T; next?: T } | null {
  if (!text.set) return null
  const parts = partsOfSet(texts, text.set.key)
  const at = parts.findIndex((other) => other.id === text.id)
  return { parts, previous: at > 0 ? parts[at - 1] : undefined, next: at >= 0 ? parts[at + 1] : undefined }
}

/** What a set's card says of the set itself. */
export interface SetSummary {
  key: string
  title: string
  parts: number
}

export type SetGroup<T> = { kind: 'text'; item: T } | { kind: 'set'; set: SetSummary; items: T[] }

/**
 * A list with the parts of each set gathered into one entry, placed where the first of them appears (the best
 * match while searching, the title's place while browsing) and holding the given parts in part order. Texts outside
 * a set keep their places.
 */
export function groupBySet<T>(items: readonly T[], setOf: (item: T) => TextSet | undefined): SetGroup<T>[] {
  const groups: SetGroup<T>[] = []
  const sets = new Map<string, { kind: 'set'; set: SetSummary; items: T[] }>()
  for (const item of items) {
    const set = setOf(item)
    if (!set) {
      groups.push({ kind: 'text', item })
      continue
    }
    const group = sets.get(set.key)
    if (group) group.items.push(item)
    else {
      const created = { kind: 'set' as const, set: { key: set.key, title: set.title, parts: set.parts }, items: [item] }
      sets.set(set.key, created)
      groups.push(created)
    }
  }
  for (const group of sets.values()) group.items.sort((a, b) => (setOf(a)?.part ?? 0) - (setOf(b)?.part ?? 0))
  return groups
}

/**
 * The part to say next: the one after the part said last; after the last part (or before any), the first part not
 * said yet, else the first. `parts` in part order.
 */
export function continuePart<T>(parts: readonly T[], lastSaid: (part: T) => number | undefined): T | undefined {
  let latest = -1
  parts.forEach((part, index) => {
    const at = lastSaid(part)
    const best = latest >= 0 ? lastSaid(parts[latest] as T) : undefined
    if (at !== undefined && (best === undefined || at > best)) latest = index
  })
  if (latest >= 0 && latest < parts.length - 1) return parts[latest + 1]
  return parts.find((part) => lastSaid(part) === undefined) ?? parts[0]
}

/**
 * A part's own topic: its title without the set's name in front, starting with a capital as a line of its own
 * (*Przeciw czarom: zniszczenie kotła* → *Zniszczenie kotła*).
 */
export function partTopic(title: string, set: Pick<TextSet, 'title'>): string {
  const prefix = `${set.title}:`
  const topic = title.startsWith(prefix) ? title.slice(prefix.length).trim() || title : title
  return topic.charAt(0).toLocaleUpperCase() + topic.slice(1)
}
