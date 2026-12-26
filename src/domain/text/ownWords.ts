import { countWords } from './countWords'

/*
 * A place in a prayer for one's own words (DECISIONS #181): a sentence of the shape `[… name your request]`. The shape is
 * the only marker, so own prayers, copies, share links and backups carry it as they carry any sentence. `[…]` alone is an
 * elision and `[name]` a fill-in: neither is a moment. Pure module.
 */

const MOMENT = /^\[\s*(?:…|\.{3})\s*([^[\]]*?)\s*\]$/u
const MOMENT_INSIDE = /(\[\s*(?:…|\.{3})[^[\]]*\])/u

/** What the moment asks for ("name your request"), or null when the sentence is an ordinary one. */
export function ownWordsPrompt(content: string): string | null {
  const prompt = MOMENT.exec(content.trim())?.[1]
  return prompt !== undefined && countWords(prompt) > 0 ? prompt : null
}

export const isOwnWords = (content: string): boolean => ownWordsPrompt(content) !== null

/** The sentence that marks a moment with this prompt. */
export const ownWordsSentence = (prompt: string): string => `[… ${prompt}]`

/** Splits a paragraph around its moments, each of which becomes a part of its own. */
export function splitAtOwnWords(text: string): string[] {
  return text
    .split(MOMENT_INSIDE)
    .reduce<string[]>((parts, part) => {
      const last = parts.at(-1)
      // An elision (`[…]`) was cut out too: put it back where it stood.
      const joins = last !== undefined && !isOwnWords(part) && !isOwnWords(last)
      return joins ? [...parts.slice(0, -1), last + part] : [...parts, part]
    }, [])
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
}
