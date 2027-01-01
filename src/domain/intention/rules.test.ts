import { describe, expect, it } from 'vitest'
import {
  cleanBody,
  cleanTitle,
  fitWithin,
  galleryOrder,
  INTENTION_BODY_MAX,
  INTENTION_TITLE_MAX,
  intentionText,
  intentionTitle,
  isPhotoData,
  isWorthKeeping,
  PHOTO_DATA_MAX,
  reordered,
} from './rules'

describe('an intention’s words', () => {
  it('keeps line breaks, drops trailing spaces and runs of empty lines', () => {
    expect(cleanBody('  A home.  \r\n\r\n\r\n\r\nWith a garden.\t\n- peace\n')).toBe('A home.\n\nWith a garden.\n- peace')
  })

  it('cuts at the limit', () => {
    expect(cleanBody('a'.repeat(INTENTION_BODY_MAX + 50))).toHaveLength(INTENTION_BODY_MAX)
    expect(cleanTitle(`  a   b ${'c'.repeat(200)}`)).toHaveLength(INTENTION_TITLE_MAX)
  })

  it('is named by its title, else by its first line', () => {
    expect(intentionTitle({ title: 'A home', body: 'x' })).toBe('A home')
    expect(intentionTitle({ title: '', body: '\n  Peace at   home \nmore' })).toBe('Peace at home')
    expect(intentionTitle({ title: '', body: '' })).toBe('')
  })

  it('does not repeat the line that serves as the title', () => {
    expect(intentionText({ title: 'A home', body: 'With a garden.\nAnd light.' })).toBe('With a garden.\nAnd light.')
    expect(intentionText({ title: '', body: 'Peace at home\n\nFor all of us.' })).toBe('For all of us.')
    expect(intentionText({ title: '', body: 'Peace at home' })).toBe('')
    // Too long to be a title whole: nothing of it may be lost.
    const long = 'word '.repeat(40).trim()
    expect(intentionText({ title: '', body: `${long}\nnext` })).toBe(`${long}\nnext`)
  })

  it('needs a title, words or a photograph', () => {
    expect(isWorthKeeping(' ', '\n ', 0)).toBe(false)
    expect(isWorthKeeping('', '', 1)).toBe(true)
    expect(isWorthKeeping('', 'x', 0)).toBe(true)
  })
})

describe('a photograph', () => {
  it('is fitted within the edge and never enlarged', () => {
    expect(fitWithin(4000, 3000, 1280)).toEqual({ width: 1280, height: 960 })
    expect(fitWithin(3000, 4000, 1280)).toEqual({ width: 960, height: 1280 })
    expect(fitWithin(800, 600, 1280)).toEqual({ width: 800, height: 600 })
    expect(fitWithin(5000, 2, 1280)).toEqual({ width: 1280, height: 1 })
    expect(fitWithin(0, 0, 1280)).toEqual({ width: 0, height: 0 })
  })

  it('is only a WebP or JPEG data URL of a bounded size', () => {
    expect(isPhotoData('data:image/webp;base64,AAAA')).toBe(true)
    expect(isPhotoData('data:image/jpeg;base64,AAA=')).toBe(true)
    expect(isPhotoData('data:image/svg+xml;base64,AAAA')).toBe(false)
    expect(isPhotoData('data:text/html;base64,AAAA')).toBe(false)
    expect(isPhotoData('https://example.com/a.jpg')).toBe(false)
    expect(isPhotoData('data:image/webp;base64,AA"onerror="x')).toBe(false)
    expect(isPhotoData(`data:image/webp;base64,${'A'.repeat(PHOTO_DATA_MAX)}`)).toBe(false)
    expect(isPhotoData(7)).toBe(false)
  })

  it('is numbered from zero in its order', () => {
    const photos = [{ id: 'a', order: 0 }, { id: 'b', order: 4 }]
    const next = reordered(photos)
    expect(next.map(({ order }) => order)).toEqual([0, 1])
    expect(next[0]).toBe(photos[0])
  })
})

describe('the gallery', () => {
  const items = [
    { id: 'old', createdAt: 1 },
    { id: 'answered', createdAt: 5, answeredAt: 9 },
    { id: 'new', createdAt: 3 },
  ]

  it('shows those still asked for first, newest first', () => {
    expect(galleryOrder(items).map(({ id }) => id)).toEqual(['new', 'old', 'answered'])
  })

  it('filters', () => {
    expect(galleryOrder(items, 'waiting').map(({ id }) => id)).toEqual(['new', 'old'])
    expect(galleryOrder(items, 'answered').map(({ id }) => id)).toEqual(['answered'])
  })
})
