import { describe, expect, it } from 'vitest'
import { chapterStarts } from './chapters'

describe('chapterStarts', () => {
  it('finds every chapter, also one that begins inside a reading', () => {
    expect(
      chapterStarts([
        [1, 1, 1, 6, 96],
        [2, 1, 2, 10, 115],
        [2, 11, 3, 7, 112],
        [3, 8, 5, 2, 121],
      ]),
    ).toEqual([
      { chapter: 1, reading: 0 },
      { chapter: 2, reading: 1 },
      { chapter: 3, reading: 2 },
      { chapter: 4, reading: 3 },
      { chapter: 5, reading: 3 },
    ])
  })
})
