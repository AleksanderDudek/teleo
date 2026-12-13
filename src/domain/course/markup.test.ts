import { describe, expect, it } from 'vitest'
import { inlineMarks } from './markup'

describe('inlineMarks', () => {
  it('keeps plain text as one run', () => {
    expect(inlineMarks('Just words.')).toEqual([{ text: 'Just words.' }])
  })

  it('reads bold and italic runs between plain ones', () => {
    expect(inlineMarks('Nowe narodzenie **nie jest** formułą, tylko *zmianą*.')).toEqual([
      { text: 'Nowe narodzenie ' },
      { text: 'nie jest', bold: true },
      { text: ' formułą, tylko ' },
      { text: 'zmianą', italic: true },
      { text: '.' },
    ])
  })

  it('handles marks at the edges and side by side', () => {
    expect(inlineMarks('**One.** *two*')).toEqual([{ text: 'One.', bold: true }, { text: ' ' }, { text: 'two', italic: true }])
  })

  it('leaves a stray asterisk as it is', () => {
    expect(inlineMarks('A * star and **open')).toEqual([{ text: 'A * star and **open' }])
  })
})
