import { countWords } from '@/domain/text/countWords'
import { isOwnWords } from '@/domain/text/ownWords'
import {
  LONG_SEGMENT_WORDS,
  MAX_SEGMENTS_PER_TEXT,
  MAX_WORDS_PER_SEGMENT,
  SHORT_SEGMENT_WORDS,
} from './constants'

export type SegmentIssue =
  | { kind: 'long'; index: number; words: number; suggestedSplitWord: number }
  | { kind: 'tooLong'; index: number; words: number; suggestedSplitWord: number }
  | { kind: 'short'; index: number; words: number; mergeWith: 'previous' | 'next' }
  | { kind: 'digits'; index: number }
  | { kind: 'tooMany'; count: number }

// Closing quotes/brackets allowed between a mark and the end of its word,
// e.g. the `;` in `koniec;”`. Mirrors the fallback sentence boundary's set.
const CLOSING_QUOTES = ')\\]"\'’”»'
const ENDS_WITH_SEMICOLON_OR_COLON = new RegExp(`[;:][${CLOSING_QUOTES}]*$`)
const ENDS_WITH_COMMA = new RegExp(`,[${CLOSING_QUOTES}]*$`)

/**
 * Word index of the nearest end-of-word match for `pattern` to the middle of
 * `words`, or `null` if none carry it. A mark only counts when it ends the
 * word (optionally followed by closing quotes/brackets) — `8:00` and `J
 * 3:16` don't count as colon split points.
 */
function nearestMiddleCandidate(words: readonly string[], pattern: RegExp): number | null {
  const middle = words.length / 2
  const candidates = words
    .slice(0, -1) // a mark on the very last word leaves nothing to split off
    .flatMap((word, i) => (pattern.test(word) ? [i + 1] : []))
  if (candidates.length === 0) return null
  return candidates.reduce((best, candidate) =>
    Math.abs(candidate - middle) < Math.abs(best - middle) ? candidate : best,
  )
}

/**
 * Word index where a second part would start if `segment` were split there
 * (spec §7.2/4): after the `;`/`:` nearest the middle when there is one,
 * else after the `,` nearest the middle, else at the middle word boundary.
 * `null` for segments with fewer than two words, which can't be split.
 */
export function suggestSplitPoint(segment: string): number | null {
  const words = segment.trim().split(/\s+/)
  if (words.length < 2) return null

  return (
    nearestMiddleCandidate(words, ENDS_WITH_SEMICOLON_OR_COLON) ??
    nearestMiddleCandidate(words, ENDS_WITH_COMMA) ??
    Math.round(words.length / 2)
  )
}

/** `suggestSplitPoint`, asserting non-null: any segment with words > LONG_SEGMENT_WORDS has ≥ 2 words. */
function requireSplitPoint(segment: string): number {
  const point = suggestSplitPoint(segment)
  if (point === null) {
    throw new Error('unreachable: a segment long enough to flag always has a split point')
  }
  return point
}

const HAS_DIGIT = /\p{Nd}/u

/**
 * Flags segments that need attention before a text can be saved (spec §7.2):
 * too long/short, containing digits, or the text having too many segments.
 * Ordered by segment index, with `tooMany` first.
 */
export function analyzeSegments(segments: readonly string[]): SegmentIssue[] {
  const issues: SegmentIssue[] = []

  if (segments.length > MAX_SEGMENTS_PER_TEXT) {
    issues.push({ kind: 'tooMany', count: segments.length })
  }

  segments.forEach((segment, index) => {
    const wordCount = countWords(segment)

    if (wordCount > MAX_WORDS_PER_SEGMENT) {
      issues.push({
        kind: 'tooLong',
        index,
        words: wordCount,
        suggestedSplitWord: requireSplitPoint(segment),
      })
    } else if (wordCount > LONG_SEGMENT_WORDS) {
      issues.push({
        kind: 'long',
        index,
        words: wordCount,
        suggestedSplitWord: requireSplitPoint(segment),
      })
    }

    // A moment for one's own words is not spoken as written: neither its length nor its digits matter, and nothing is
    // merged into it (DECISIONS #181).
    if (isOwnWords(segment)) return

    const joinable = (at: number) => segments[at] !== undefined && !isOwnWords(segments[at])
    const mergeWith = joinable(index - 1) ? 'previous' : joinable(index + 1) ? 'next' : null
    if (wordCount < SHORT_SEGMENT_WORDS && mergeWith) {
      issues.push({ kind: 'short', index, words: wordCount, mergeWith })
    }

    if (HAS_DIGIT.test(segment)) {
      issues.push({ kind: 'digits', index })
    }
  })

  return issues
}
