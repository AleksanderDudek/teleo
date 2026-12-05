import { describe, expect, it } from 'vitest'
import { biasPhrases } from './phrases'

describe('biasPhrases (DECISIONS #147)', () => {
  it('boosts the sentence to say most, then its longer words, then the next sentences and theirs', () => {
    expect(biasPhrases(['Ojcze nasz, któryś jest w niebie.', 'Święć się imię Twoje.'])).toEqual([
      { phrase: 'Ojcze nasz któryś jest w niebie', boost: 3 },
      { phrase: 'Ojcze', boost: 2 },
      { phrase: 'któryś', boost: 2 },
      { phrase: 'niebie', boost: 2 },
      { phrase: 'Święć się imię Twoje', boost: 1.5 },
      { phrase: 'Święć', boost: 1 },
      { phrase: 'Twoje', boost: 1 },
    ])
  })

  it('lists a word once, with its strongest boost', () => {
    expect(biasPhrases(['Jezus jest Panem.', 'Jezus żyje.']).filter(({ phrase }) => phrase.toLowerCase() === 'jezus')).toEqual([
      { phrase: 'Jezus', boost: 2 },
    ])
  })

  it('keeps the words of a long sentence but not the sentence itself', () => {
    const long = 'In the name of Jesus I cancel every evil plan of the enemy against my family and my home.'
    const phrases = biasPhrases([long]).map(({ phrase }) => phrase)
    expect(phrases).not.toContain(long.replace('.', ''))
    expect(phrases).toEqual(['Jesus', 'cancel', 'every', 'enemy', 'against', 'family'])
  })

  it('offers at most forty phrases, the sentence to say first', () => {
    const many = Array.from({ length: 30 }, (_, i) => `Sentence ${'abcdefghijklmnopqrstuvwxyz'[i % 26]}word${i} here.`)
    const phrases = biasPhrases(many)
    expect(phrases).toHaveLength(40)
    expect(phrases[0]).toEqual({ phrase: many[0]!.replace('.', ''), boost: 3 })
  })

  it('has nothing to offer without words', () => {
    expect(biasPhrases([])).toEqual([])
    expect(biasPhrases(['— …'])).toEqual([])
  })
})
