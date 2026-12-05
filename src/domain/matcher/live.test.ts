import { describe, expect, it } from 'vitest'
import { matchPrefix, progressOf } from './live'
import type { PrefixOptions } from './types'

const JESTEM = 'Jestem spokojny i pewny siebie.'
const PL_20 =
  'Każdego dnia rano wstaję wcześnie, dziękuję za nowy dzień i spokojnie planuję wszystkie ważne sprawy, które czekają na mnie dzisiaj.'
const EN_20 =
  'Every morning I choose to breathe slowly, listen carefully, speak kindly and walk calmly toward the goals that matter most.'

const pl: PrefixOptions = { lang: 'pl' }
const en: PrefixOptions = { lang: 'en' }

/** The words of a sentence as a transcript would have them: lowercase, no punctuation. */
const spokenWords = (sentence: string) => sentence.toLowerCase().replace(/[.,]/g, '').split(' ')

describe('matchPrefix', () => {
  it('accepts the sentence and leaves the rest of the window for the next one', () => {
    const match = matchPrefix(JESTEM, 'jestem spokojny i pewny siebie chleba naszego', pl)
    expect(match?.consumedRawWords).toBe(5)
    expect(match?.result).toMatchObject({
      accepted: true,
      coverage: 1,
      matched: 5,
      extra: 0,
      reason: null,
      bestAlternativeIndex: 0,
      transcript: 'jestem spokojny i pewny siebie',
    })
    expect(match?.result.ops).toHaveLength(5)
  })

  it('waits while the sentence is unfinished', () => {
    expect(matchPrefix(JESTEM, 'jestem spokojny i pewny', pl)).toBeNull()
  })

  it('rejects an extra word inside the sentence', () => {
    expect(matchPrefix(JESTEM, 'jestem bardzo spokojny i pewny siebie', pl)).toBeNull()
  })

  it('never accepts before the last word is said, even at 95% coverage', () => {
    expect(matchPrefix(PL_20, spokenWords(PL_20).slice(0, 19).join(' '), pl)).toBeNull()
  })

  it('accepts one omitted word in 20 once the last word is said', () => {
    const said = spokenWords(PL_20).filter((_, index) => index !== 6)
    expect(matchPrefix(PL_20, [...said, 'chleba'].join(' '), pl)).toMatchObject({
      consumedRawWords: 19,
      result: { accepted: true, coverage: 0.95, missing: 1 },
    })
  })

  it('skips the repeated tail of the previous sentence', () => {
    const match = matchPrefix('I am calm', 'calm I am calm I am calm', {
      ...en,
      previousTail: ['am', 'calm'],
    })
    expect(match?.consumedRawWords).toBe(4)
    expect(match?.result.ops.map((entry) => entry.op)).toEqual(['match', 'match', 'match'])
  })

  it('leaves the skipped tail out of the transcript it keeps (the prayer review reads it, DECISIONS #148)', () => {
    const match = matchPrefix('Dziękuję za nowy dzień.', 'pewny siebie dziękuję za nowy dzień', {
      ...pl,
      previousTail: ['pewny', 'siebie'],
    })
    expect(match?.consumedRawWords).toBe(6)
    expect(match?.result).toMatchObject({ accepted: true, extra: 0, transcript: 'dziękuję za nowy dzień' })
    expect(matchPrefix('I am calm', 'are so kind I am calm', { ...en, previousTail: ['you', 'are', 'so', 'kind'] })?.result.transcript).toBe(
      'I am calm',
    )
  })

  it('does not swallow a genuine repetition as the previous tail', () => {
    const match = matchPrefix('I am calm', 'I am calm I am calm', {
      ...en,
      previousTail: ['i', 'am', 'calm'],
    })
    expect(match?.consumedRawWords).toBe(3)
    expect(match?.result.transcript).toBe('I am calm')
  })

  it('skips at most three tail words', () => {
    const options = { ...en, previousTail: ['you', 'are', 'so', 'kind'] }
    expect(matchPrefix('I am calm', 'are so kind I am calm', options)?.consumedRawWords).toBe(6)
    expect(matchPrefix('I am calm', 'you are so kind I am calm', options)).toBeNull()
  })

  it('skips only leading tail words', () => {
    expect(matchPrefix('I am calm', 'I am so calm', { ...en, previousTail: ['so'] })).toBeNull()
  })

  it('consumes the raw words of a number spelled out', () => {
    expect(matchPrefix('Mam 10 celów.', 'mam dziesięć celów i', pl)?.consumedRawWords).toBe(3)
  })

  it('consumes fillers before the end of the sentence but not after it', () => {
    expect(matchPrefix('I am calm', 'um I am calm', en)?.consumedRawWords).toBe(4)
    expect(matchPrefix('I am calm', 'I am calm um', en)?.consumedRawWords).toBe(3)
  })

  it('accepts a misheard word inside the sentence as a word not said', () => {
    const said = spokenWords(EN_20).map((word, index) => (index === 12 ? 'run' : word))
    const window = [...said, 'amen'].join(' ')
    expect(matchPrefix(EN_20, window, en)).toMatchObject({
      consumedRawWords: 20,
      result: { accepted: true, wrong: 1, coverage: 0.95 },
    })
  })

  it('follows the coverage it is given (the rung of the ladder)', () => {
    const TEN = 'Każdego dnia rano wstaję wcześnie i dziękuję za nowy dzień.'
    const window = 'każdego dnia rano wcześnie i za nowy dzień chleba naszego'
    expect(matchPrefix(TEN, window, pl)).toBeNull()
    expect(matchPrefix(TEN, window, { ...pl, threshold: 0.8 })).toMatchObject({
      consumedRawWords: 8,
      result: { accepted: true, missing: 2, threshold: 0.8 },
    })
  })

  it('has nothing to accept without words on either side', () => {
    expect(matchPrefix('—', 'anything', en)).toBeNull()
    expect(matchPrefix('I am calm', '', en)).toBeNull()
    expect(matchPrefix('I am calm', 'um', en)).toBeNull()
  })
})

describe('progressOf', () => {
  it('marks the words said so far', () => {
    expect(progressOf(JESTEM, 'jestem spokojny', 'pl')).toEqual({
      covered: [true, true, false, false, false],
      errors: 0,
      added: 0,
      lastCovered: 1,
    })
  })

  it('counts an extra word as an error', () => {
    expect(progressOf(JESTEM, 'jestem bardzo spokojny', 'pl')).toEqual({
      covered: [true, true, false, false, false],
      errors: 1,
      added: 1,
      lastCovered: 1,
    })
  })

  it('counts a wrong word as an error', () => {
    expect(progressOf('I am calm today', 'I am cold today', 'en')).toEqual({
      covered: [true, true, false, true],
      errors: 1,
      added: 0,
      lastCovered: 3,
    })
  })

  it('reads a word left out as skipped rather than the next word as extra', () => {
    expect(progressOf(JESTEM, 'jestem spokojny pewny', 'pl')).toEqual({
      covered: [true, true, false, true, false],
      errors: 0,
      added: 0,
      lastCovered: 3,
    })
  })

  it('counts near matches as said and ignores fillers', () => {
    expect(progressOf('Zdrowaś Maryjo, łaski pełna', 'yyy zdrowas maryjo', 'pl')).toEqual({
      covered: [true, true, false, false],
      errors: 0,
      added: 0,
      lastCovered: 1,
    })
  })

  it("covers a raw word only once all its tokens are said (I'm = i + am)", () => {
    expect(progressOf("I'm calm", 'I', 'en').covered).toEqual([false, false])
    expect(progressOf("I'm calm", 'I am', 'en')).toMatchObject({
      covered: [true, false],
      lastCovered: 0,
    })
  })

  it('never covers a word without letters or digits', () => {
    expect(progressOf('Ojcze nasz — któryś jest', 'ojcze nasz któryś', 'pl')).toMatchObject({
      covered: [true, true, false, true, false],
      lastCovered: 3,
    })
  })

  it('has nothing covered before anything is said', () => {
    expect(progressOf(JESTEM, '', 'pl')).toEqual({
      covered: [false, false, false, false, false],
      errors: 0,
      added: 0,
      lastCovered: -1,
    })
  })
})

describe('live mode — speech-recognition artefacts', () => {
  const plOptions = { lang: 'pl' as const }

  it('ends the sentence when two words arrive merged', () => {
    const match = matchPrefix('Ojcze nasz, któryś jest w niebie.', 'ojcze nasz któryś jest wniebie święć się', plOptions)
    expect(match).toMatchObject({ result: { accepted: true }, consumedRawWords: 5 })
  })

  it('ends the sentence when a word arrives split in two', () => {
    const match = matchPrefix('A ziemia była niekształtowna.', 'a ziemia była nie kształtowna i ciemność', plOptions)
    expect(match).toMatchObject({ result: { accepted: true }, consumedRawWords: 5 })
  })

  it('marks merged and split words as heard', () => {
    expect(progressOf('Ojcze nasz, któryś jest w niebie.', 'ojcze nasz któryś jest wniebie', 'pl').covered).toEqual([true, true, true, true, true, true])
    expect(progressOf('A ziemia była niekształtowna.', 'a ziemia była nie kształtowna', 'pl').covered).toEqual([true, true, true, true])
  })
})

describe('matchPrefix — gentle checking forgives words of one\'s own (DECISIONS #146)', () => {
  const gentle: PrefixOptions = { lang: 'pl', threshold: 0.6, gentle: true }

  it('ends the sentence after its last word, with the added words inside it', () => {
    const match = matchPrefix(JESTEM, 'jestem dziś bardzo spokojny i pewny siebie idę dalej', gentle)
    expect(match?.consumedRawWords).toBe(7)
    expect(match?.result).toMatchObject({ accepted: true, coverage: 1, extra: 2, transcript: 'jestem dziś bardzo spokojny i pewny siebie' })
  })

  it('reaches as far as the allowance for a long sentence', () => {
    const words = spokenWords(PL_20)
    const said = [...words.slice(0, 10), 'Panie', 'mój', 'Boże', ...words.slice(10)].join(' ')
    expect(matchPrefix(PL_20, `${said} chleba naszego`, gentle)?.result).toMatchObject({ accepted: true, extra: 3, coverage: 1 })
  })

  it('does not look past three words of its own for its last word: they are the next sentence', () => {
    // "siebie" dropped; the next sentence ends with it four words on.
    expect(matchPrefix(JESTEM, 'jestem spokojny i pewny idę dalej sam z siebie', gentle)).toBeNull()
    expect(matchPrefix(JESTEM, 'jestem spokojny i pewny Boże mój siebie', gentle)?.consumedRawWords).toBe(7)
  })

  it('keeps the rule on added words without `gentle`', () => {
    expect(matchPrefix(JESTEM, 'jestem dziś spokojny i pewny siebie', { lang: 'pl', threshold: 0.6 })).toBeNull()
  })
})
