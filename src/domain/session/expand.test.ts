import { describe, expect, it } from 'vitest'
import { clampRepeat, countTemplateSegments, expandTemplate } from './expand'
import type { SegmentsByText, TemplateItem } from './types'

function segs(...ids: string[]): { id: string }[] {
  return ids.map((id) => ({ id }))
}

describe('clampRepeat', () => {
  it.each([
    [0, 1],
    [2.6, 3],
    [999, 333],
    [Number.NaN, 1],
    [1, 1],
    [333, 333],
    [333.4, 333],
    [-3, 1],
  ])('clamps %j to %j', (input, expected) => {
    expect(clampRepeat(input)).toBe(expected)
  })
})

describe('expandTemplate', () => {
  it('expands a rosary decade into 26 fullText entries across 12 blocks', () => {
    const segments: SegmentsByText = new Map([
      ['A', segs('a1', 'a2', 'a3', 'a4')],
      ['B', segs('b1', 'b2')],
      ['C', segs('c1', 'c2')],
    ])
    const items: TemplateItem[] = [
      { textId: 'A', repeat: 1 },
      { textId: 'B', repeat: 10 },
      { textId: 'C', repeat: 1 },
    ]

    const { plan, overLimit, missingTextIds } = expandTemplate(items, segments)

    expect(plan).toHaveLength(26)
    expect(overLimit).toBe(false)
    expect(missingTextIds).toEqual([])
    expect(plan.every((e) => e.fullText)).toBe(true)

    // Block 0: text A, 4 entries, produced by items[0]
    expect(plan.slice(0, 4).map((e) => e.segmentId)).toEqual(['a1', 'a2', 'a3', 'a4'])
    expect(plan.slice(0, 4).every((e) => e.block === 0 && e.textId === 'A' && e.item === 0)).toBe(
      true,
    )

    // Blocks 1..10: text B, 2 entries each, produced by items[1]
    for (let rep = 0; rep < 10; rep++) {
      const block = plan.slice(4 + rep * 2, 4 + rep * 2 + 2)
      expect(block.map((e) => e.segmentId)).toEqual(['b1', 'b2'])
      expect(block.every((e) => e.block === rep + 1 && e.textId === 'B' && e.item === 1)).toBe(
        true,
      )
    }

    // Block 11: text C, 2 entries, produced by items[2]
    expect(plan.slice(24, 26).map((e) => e.segmentId)).toEqual(['c1', 'c2'])
    expect(plan.slice(24, 26).every((e) => e.block === 11 && e.textId === 'C' && e.item === 2)).toBe(
      true,
    )

    const blockNumbers = new Set(plan.map((e) => e.block))
    expect(blockNumbers.size).toBe(12)
    expect(Math.max(...blockNumbers)).toBe(11)
  })

  it('marks a strict subset selection as not fullText, in the requested order', () => {
    const segments: SegmentsByText = new Map([['A', segs('a1', 'a2', 'a3', 'a4')]])
    const items: TemplateItem[] = [{ textId: 'A', repeat: 1, segmentIds: ['a2', 'a4'] }]

    const { plan } = expandTemplate(items, segments)

    expect(plan.map((e) => e.segmentId)).toEqual(['a2', 'a4'])
    expect(plan.every((e) => e.fullText === false)).toBe(true)
  })

  it('marks a reordered full selection as not fullText (order matters)', () => {
    const segments: SegmentsByText = new Map([['A', segs('a1', 'a2', 'a3', 'a4')]])
    const items: TemplateItem[] = [
      { textId: 'A', repeat: 1, segmentIds: ['a4', 'a3', 'a2', 'a1'] },
    ]

    const { plan } = expandTemplate(items, segments)

    expect(plan.map((e) => e.segmentId)).toEqual(['a4', 'a3', 'a2', 'a1'])
    expect(plan.every((e) => e.fullText === false)).toBe(true)
  })

  it('ignores segmentIds not present in the active list', () => {
    const segments: SegmentsByText = new Map([['A', segs('a1', 'a2', 'a3')]])
    const items: TemplateItem[] = [{ textId: 'A', repeat: 1, segmentIds: ['a1', 'zzz', 'a3'] }]

    const { plan, missingTextIds } = expandTemplate(items, segments)

    expect(plan.map((e) => e.segmentId)).toEqual(['a1', 'a3'])
    expect(missingTextIds).toEqual([])
  })

  it('treats an unknown text as missing', () => {
    const segments: SegmentsByText = new Map([['A', segs('a1')]])
    const items: TemplateItem[] = [{ textId: 'Z', repeat: 1 }]

    const { plan, missingTextIds } = expandTemplate(items, segments)

    expect(plan).toEqual([])
    expect(missingTextIds).toEqual(['Z'])
  })

  it('treats a text with no active segments as missing', () => {
    const segments: SegmentsByText = new Map([['E', []]])
    const items: TemplateItem[] = [{ textId: 'E', repeat: 1 }]

    const { plan, missingTextIds } = expandTemplate(items, segments)

    expect(plan).toEqual([])
    expect(missingTextIds).toEqual(['E'])
  })

  it('treats segmentIds that all miss the active list as missing', () => {
    const segments: SegmentsByText = new Map([['A', segs('a1', 'a2')]])
    const items: TemplateItem[] = [{ textId: 'A', repeat: 1, segmentIds: ['zzz', 'yyy'] }]

    const { plan, missingTextIds } = expandTemplate(items, segments)

    expect(plan).toEqual([])
    expect(missingTextIds).toEqual(['A'])
  })

  it('collects missing text ids once, in first-seen order, and skips only those items', () => {
    const segments: SegmentsByText = new Map([['A', segs('a1')]])
    const items: TemplateItem[] = [
      { textId: 'X', repeat: 1 },
      { textId: 'A', repeat: 1 },
      { textId: 'X', repeat: 2 },
      { textId: 'Y', repeat: 1 },
    ]

    const { plan, missingTextIds } = expandTemplate(items, segments)

    expect(missingTextIds).toEqual(['X', 'Y'])
    expect(plan.map((e) => e.textId)).toEqual(['A'])
    // 'A' is items[1] in the original array; its index is not compacted by the skipped items.
    expect(plan.map((e) => e.item)).toEqual([1])
  })

  it('clamps repeat (0 becomes 1 repetition) when expanding', () => {
    const segments: SegmentsByText = new Map([['A', segs('a1', 'a2')]])
    const items: TemplateItem[] = [{ textId: 'A', repeat: 0 }]

    const { plan } = expandTemplate(items, segments)

    expect(plan).toHaveLength(2)
    expect(plan.every((e) => e.block === 0)).toBe(true)
  })

  it('truncates to 333 entries and marks the cut block as not fullText', () => {
    const dIds = Array.from({ length: 7 }, (_, i) => `d${i + 1}`)
    const segments: SegmentsByText = new Map([['D', segs(...dIds)]])
    const items: TemplateItem[] = [{ textId: 'D', repeat: 50 }] // 350 raw entries, 7 per block

    const { plan, overLimit, missingTextIds } = expandTemplate(items, segments)

    expect(overLimit).toBe(true)
    expect(missingTextIds).toEqual([])
    expect(plan).toHaveLength(333)

    // Block 46 (indices 322..328) is fully included and stays fullText.
    expect(plan[322]?.block).toBe(46)
    expect(plan.slice(322, 329).every((e) => e.fullText === true)).toBe(true)

    // Block 47 (indices 329..335) is cut at 332; the surviving entries lose fullText.
    expect(plan.slice(329, 333).every((e) => e.block === 47)).toBe(true)
    expect(plan.slice(329, 333).every((e) => e.fullText === false)).toBe(true)
    expect(plan[332]?.segmentId).toBe('d4')

    const blockNumbers = new Set(plan.map((e) => e.block))
    expect(blockNumbers.size).toBe(48)
  })

  it('does not set overLimit when the plan lands exactly at 333', () => {
    const segments: SegmentsByText = new Map([['A', segs('a1', 'a2', 'a3')]])
    const items: TemplateItem[] = [{ textId: 'A', repeat: 111 }] // 333 entries exactly

    const { plan, overLimit } = expandTemplate(items, segments)

    expect(plan).toHaveLength(333)
    expect(overLimit).toBe(false)
    expect(plan.every((e) => e.fullText === true)).toBe(true)
  })

  it('does not force fullText false when the 333-cap lands exactly on a block boundary', () => {
    // 9 segments/block, 38 repeats = 342 raw entries; 333 is exactly 37 blocks (block 36 ends at 332).
    const eIds = Array.from({ length: 9 }, (_, i) => `e${i + 1}`)
    const segments: SegmentsByText = new Map([['E', segs(...eIds)]])
    const items: TemplateItem[] = [{ textId: 'E', repeat: 38 }]

    const { plan, overLimit } = expandTemplate(items, segments)

    expect(overLimit).toBe(true)
    expect(plan).toHaveLength(333)
    expect(plan[332]?.block).toBe(36)
    expect(plan.every((e) => e.fullText === true)).toBe(true)
  })

  it('deduplicates a segmentIds selection, keeping the first occurrence', () => {
    const segments: SegmentsByText = new Map([['A', segs('a1', 'a2', 'a3')]])
    const items: TemplateItem[] = [
      { textId: 'A', repeat: 1, segmentIds: ['a2', 'a1', 'a2', 'a3', 'a1'] },
    ]

    const { plan } = expandTemplate(items, segments)

    expect(plan.map((e) => e.segmentId)).toEqual(['a2', 'a1', 'a3'])
  })

  it('marks an explicit, full, in-order segmentIds selection as fullText', () => {
    const segments: SegmentsByText = new Map([['A', segs('a1', 'a2', 'a3', 'a4')]])
    const items: TemplateItem[] = [
      { textId: 'A', repeat: 1, segmentIds: ['a1', 'a2', 'a3', 'a4'] },
    ]

    const { plan } = expandTemplate(items, segments)

    expect(plan.map((e) => e.segmentId)).toEqual(['a1', 'a2', 'a3', 'a4'])
    expect(plan.every((e) => e.fullText === true)).toBe(true)
  })

  it('still collects missingTextIds from items after the 333-entry cap is reached', () => {
    const segments: SegmentsByText = new Map([
      ['A', segs('a1', 'a2')],
      // 'Z' intentionally absent from the map -> missing
    ])
    const items: TemplateItem[] = [
      { textId: 'A', repeat: 333 }, // fills the plan to the cap well before item 1 is reached
      { textId: 'Z', repeat: 1 },
    ]

    const { plan, overLimit, missingTextIds } = expandTemplate(items, segments)

    expect(overLimit).toBe(true)
    expect(plan).toHaveLength(333)
    expect(missingTextIds).toEqual(['Z'])
  })

  it('stays fast and bounded for a huge template instead of building millions of entries', () => {
    const hugeIds = Array.from({ length: 100_000 }, (_, i) => `h${i}`)
    const segments: SegmentsByText = new Map([['H', segs(...hugeIds)]])
    const items: TemplateItem[] = [{ textId: 'H', repeat: 150 }]

    const start = performance.now()
    const { plan, overLimit } = expandTemplate(items, segments)
    const elapsedMs = performance.now() - start

    expect(overLimit).toBe(true)
    expect(plan).toHaveLength(333)
    expect(elapsedMs).toBeLessThan(500)
  })
})

describe('countTemplateSegments', () => {
  it('counts the rosary decade total', () => {
    const segments: SegmentsByText = new Map([
      ['A', segs('a1', 'a2', 'a3', 'a4')],
      ['B', segs('b1', 'b2')],
      ['C', segs('c1', 'c2')],
    ])
    const items: TemplateItem[] = [
      { textId: 'A', repeat: 1 },
      { textId: 'B', repeat: 10 },
      { textId: 'C', repeat: 1 },
    ]

    expect(countTemplateSegments(items, segments)).toBe(26)
  })

  it('applies no cap, unlike expandTemplate', () => {
    const dIds = Array.from({ length: 7 }, (_, i) => `d${i + 1}`)
    const segments: SegmentsByText = new Map([['D', segs(...dIds)]])
    const items: TemplateItem[] = [{ textId: 'D', repeat: 25 }]

    expect(countTemplateSegments(items, segments)).toBe(175)
  })

  it('skips missing items without counting them', () => {
    const segments: SegmentsByText = new Map([['A', segs('a1', 'a2')]])
    const items: TemplateItem[] = [
      { textId: 'Z', repeat: 5 },
      { textId: 'A', repeat: 1 },
    ]

    expect(countTemplateSegments(items, segments)).toBe(2)
  })
})
