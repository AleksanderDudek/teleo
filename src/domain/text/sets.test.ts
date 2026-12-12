import { describe, expect, it } from 'vitest'
import type { TextSet } from '@/domain/types'
import { continuePart, groupBySet, partsOfSet, partTopic, setNeighbours, setToContinue } from './sets'

const part = (id: string, key: string, n: number, of: number, title = 'Against Witchcraft'): { id: string; set: TextSet } => ({
  id,
  set: { key, title, part: n, parts: of },
})
const plain = (id: string) => ({ id, set: undefined as TextSet | undefined })

describe('partsOfSet and setNeighbours (DECISIONS #144)', () => {
  const texts = [part('c', 'w', 3, 3), plain('x'), part('a', 'w', 1, 3), part('b', 'w', 2, 3), part('z', 'other', 1, 2)]

  it('lists the parts of a set in part order', () => {
    expect(partsOfSet(texts, 'w').map((t) => t.id)).toEqual(['a', 'b', 'c'])
  })

  it('finds the parts before and after a part', () => {
    const middle = setNeighbours(texts[3]!, texts)
    expect(middle?.previous?.id).toBe('a')
    expect(middle?.next?.id).toBe('c')
    expect(middle?.parts.map((t) => t.id)).toEqual(['a', 'b', 'c'])
    expect(setNeighbours(texts[2]!, texts)?.previous).toBeUndefined()
    expect(setNeighbours(texts[0]!, texts)?.next).toBeUndefined()
  })

  it('has nothing to say about a text outside a set', () => {
    expect(setNeighbours(texts[1]!, texts)).toBeNull()
  })
})

describe('groupBySet', () => {
  it('gathers the parts of a set where the first of them appears, in part order; other texts stay where they are', () => {
    const ranked = [part('b', 'w', 2, 3), plain('x'), part('z', 'other', 1, 1), part('a', 'w', 1, 3)]
    const groups = groupBySet(ranked, (t) => t.set)
    expect(groups.map((g) => (g.kind === 'set' ? `${g.set.key}:${g.items.map((t) => t.id).join('')}` : g.item.id))).toEqual([
      'w:ab',
      'x',
      'other:z',
    ])
    const first = groups[0]
    expect(first?.kind === 'set' && first.set).toEqual({ key: 'w', title: 'Against Witchcraft', parts: 3 })
  })
})

describe('continuePart', () => {
  const parts = [part('a', 'w', 1, 3), part('b', 'w', 2, 3), part('c', 'w', 3, 3)]

  it('starts a set never said with its first part', () => {
    expect(continuePart(parts, () => undefined)?.id).toBe('a')
  })

  it('goes on after the part said last', () => {
    const last: Record<string, number> = { a: 10, b: 30, c: 20 }
    expect(continuePart(parts, (t) => last[t.id])?.id).toBe('c')
  })

  it('after the last part, returns to the first part not said yet, else to the first', () => {
    expect(continuePart(parts, (t) => ({ c: 5 })[t.id])?.id).toBe('a')
    expect(continuePart(parts, (t) => ({ a: 1, c: 5 })[t.id])?.id).toBe('b')
    expect(continuePart(parts, (t) => ({ a: 1, b: 2, c: 5 })[t.id])?.id).toBe('a')
  })
})

describe('partTopic', () => {
  it('drops the name of the set in front of a part', () => {
    expect(partTopic('Against Witchcraft: The Cauldron', { title: 'Against Witchcraft' })).toBe('The Cauldron')
    expect(partTopic('Something else', { title: 'Against Witchcraft' })).toBe('Something else')
    expect(partTopic('Przeciw czarom: zniszczenie kotła', { title: 'Przeciw czarom' })).toBe('Zniszczenie kotła')
  })
})

describe('setToContinue (DECISIONS #161)', () => {
  const texts = [part('a1', 'a', 1, 3, 'Armour'), part('a2', 'a', 2, 3, 'Armour'), part('a3', 'a', 3, 3, 'Armour'), part('b1', 'b', 1, 2, 'Bonds'), part('b2', 'b', 2, 2, 'Bonds'), plain('x')]

  it('offers the part after the last one said, in the set said most recently', () => {
    const said: Record<string, number> = { a1: 100, b1: 50 }
    const result = setToContinue(texts, (text) => said[text.id])
    expect(result).toMatchObject({ key: 'a', title: 'Armour', said: 1, parts: 3 })
    expect(result?.next.id).toBe('a2')
  })

  it('passes over a set said to its last part with nothing left unsaid', () => {
    const said: Record<string, number> = { a1: 10, a2: 20, a3: 300, b1: 50 }
    expect(setToContinue(texts, (text) => said[text.id])?.next.id).toBe('b2')
  })

  it('offers a part skipped earlier when the last part was said', () => {
    const said: Record<string, number> = { a1: 10, a3: 300 }
    expect(setToContinue(texts, (text) => said[text.id])?.next.id).toBe('a2')
  })

  it('needs a part said, and one said since `since`', () => {
    expect(setToContinue(texts, () => undefined)).toBeNull()
    const said: Record<string, number> = { a1: 100 }
    expect(setToContinue(texts, (text) => said[text.id], 101)).toBeNull()
    expect(setToContinue(texts, (text) => said[text.id], 100)?.next.id).toBe('a2')
  })
})
