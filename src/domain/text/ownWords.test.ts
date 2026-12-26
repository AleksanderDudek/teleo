import { describe, expect, it } from 'vitest'
import { isOwnWords, ownWordsPrompt, ownWordsSentence, splitAtOwnWords } from './ownWords'

describe('own words (DECISIONS #181)', () => {
  it('reads the prompt of a moment, with an ellipsis or three dots', () => {
    expect(ownWordsPrompt('[… name your request]')).toBe('name your request')
    expect(ownWordsPrompt(' [... powiedz, o co prosisz ] ')).toBe('powiedz, o co prosisz')
    expect(ownWordsPrompt(ownWordsSentence('say thank you'))).toBe('say thank you')
  })

  it('takes nothing else for a moment', () => {
    for (const other of ['[…]', '[... ]', '[name]', 'Hear me… [… name it]', '[… name it] Amen.', '… name it', '[… a [nested] one]']) {
      expect([other, isOwnWords(other)]).toEqual([other, false])
    }
  })

  it('cuts a paragraph around its moments and leaves elisions in place', () => {
    expect(splitAtOwnWords('Hear me [… name it] and help me.')).toEqual(['Hear me', '[… name it]', 'and help me.'])
    expect(splitAtOwnWords('God so loved […] the world.')).toEqual(['God so loved […] the world.'])
    expect(splitAtOwnWords('Plain.')).toEqual(['Plain.'])
  })
})
