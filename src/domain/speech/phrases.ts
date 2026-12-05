import type { BiasPhrase } from './SpeechEngine'

/*
 * Contextual biasing (DECISIONS #147): what the recogniser should expect while a sentence is said — the sentence itself,
 * the next ones (live mode runs on), and their longer words, which a recogniser is likeliest to mishear. Pure module.
 */

/** At most this many phrases; the sentence to say comes first, so it is never the one left out. */
const MAX_PHRASES = 40
/** A longer sentence is offered by its words only. */
const MAX_PHRASE_WORDS = 12
/** Words shorter than this are common enough to be heard right. */
const MIN_WORD_LETTERS = 5
/** Moderate boosts (the scale is 0–10): enough to tip a close call, not to hear words that were not said. */
const BOOST = { sentence: 3, word: 2, nextSentence: 1.5, nextWord: 1 } as const

const WORDS = /[^\p{L}\p{N}'’-]+/u
/** Counted with `match` only: a global pattern keeps state between `test` calls. */
const LETTERS = /\p{L}/gu
const HAS_WORD = /[\p{L}\p{N}]/u

/** Phrases for the sentence to say (`sentences[0]`) and the ones after it. */
export function biasPhrases(sentences: readonly string[]): BiasPhrase[] {
  const phrases: BiasPhrase[] = []
  const seen = new Set<string>()
  const add = (phrase: string, boost: number) => {
    const key = phrase.toLocaleLowerCase()
    if (seen.has(key) || phrases.length >= MAX_PHRASES) return
    seen.add(key)
    phrases.push({ phrase, boost })
  }
  sentences.forEach((sentence, index) => {
    const words = sentence.split(WORDS).filter((word) => HAS_WORD.test(word))
    const first = index === 0
    if (words.length > 0 && words.length <= MAX_PHRASE_WORDS) add(words.join(' '), first ? BOOST.sentence : BOOST.nextSentence)
    for (const word of words) {
      if ((word.match(LETTERS)?.length ?? 0) >= MIN_WORD_LETTERS) add(word, first ? BOOST.word : BOOST.nextWord)
    }
  })
  return phrases
}
