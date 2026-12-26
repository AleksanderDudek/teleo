import { buildDiff, evaluate, normalize, type DiffPart, type OpEntry } from '@/domain/matcher'
import { isOwnWords } from '@/domain/text/ownWords'
import type { Checking, Lang } from '@/domain/types'

/*
 * The prayer review (DECISIONS #148): when a whole text has been said in a session, each sentence is kept with what
 * was heard on its last try, and shown at the end — words said, said differently, left out, misheard, and words of
 * one's own. The last five per text are kept. Pure module.
 */

/** Recitations kept per text; writing another drops the oldest. */
export const RECITATIONS_KEPT = 5

/** One sentence of a recitation: what it says, and what was heard on its last try. */
export interface RecitedSentence {
  source: string
  /** What the recogniser heard on the last try ('' when nothing was heard). */
  said: string
  status: 'accepted' | 'skipped'
  /** Share of the sentence's words said on that try, 0..1. */
  coverage: number
  /** Tries it took (or was given before the skip). */
  tries: number
}

interface EntryLike {
  status: 'pending' | 'accepted' | 'skipped'
}

interface AttemptLike {
  /** The attempt's place in the run's plan; absent on attempts stored before the review (2026-12-05). */
  entryIndex?: number
  segmentId: string
  timestamp: number
  transcript?: string
  coverage: number
}

/** Every sentence of the block was said or skipped: the text has been gone through. */
export function isBlockSettled(entries: readonly EntryLike[], indices: readonly number[]): boolean {
  return indices.length > 0 && indices.every((index) => entries[index] !== undefined && entries[index].status !== 'pending')
}

/**
 * The sentences of a block (`indices` into the plan), each with its last try: the accepted one, or the last before a
 * skip. Attempts know their place in the plan, so a sentence said twice in one session is told apart; older ones are
 * found by their sentence.
 */
export function recitedSentences(
  indices: readonly number[],
  plan: readonly { segmentId: string }[],
  entries: readonly (EntryLike & { attempts: number })[],
  contentOf: (segmentId: string) => string | undefined,
  attempts: readonly AttemptLike[],
): RecitedSentence[] {
  return indices.flatMap((index): RecitedSentence[] => {
    const planned = plan[index]
    const entry = entries[index]
    if (!planned || !entry || entry.status === 'pending') return []
    const own = attempts.filter((attempt) =>
      attempt.entryIndex === undefined ? attempt.segmentId === planned.segmentId : attempt.entryIndex === index,
    )
    const source = contentOf(planned.segmentId) ?? ''
    // One's own words were not listened to: there is nothing to review (DECISIONS #181).
    if (isOwnWords(source)) return []
    const last = own.reduce<AttemptLike | undefined>((latest, attempt) => (!latest || attempt.timestamp > latest.timestamp ? attempt : latest), undefined)
    return [
      {
        source,
        said: last?.transcript ?? '',
        status: entry.status,
        coverage: last?.coverage ?? 0,
        tries: entry.attempts,
      },
    ]
  })
}

/** The recitations of one text to delete so that the newest `keep` remain. */
export function recitationsToDrop(rows: readonly { id: string; endedAt: number }[], keep = RECITATIONS_KEPT): string[] {
  return [...rows]
    .sort((a, b) => b.endedAt - a.endedAt)
    .slice(keep)
    .map((row) => row.id)
}

export interface SentenceReview {
  /** The sentence as written, coloured by what was heard, with the words heard that are not in it. */
  parts: DiffPart[]
  /** Words left out or misheard — and, under strict checking, words added. */
  slips: number
  /** Words added. */
  added: number
  /** The words added are the speaker's own, not slips: gentle checking, within its allowance (#146). */
  ownWords: boolean
  skipped: boolean
}

/**
 * How one sentence went. Gentle checking reads it as the player did (#146): added words are the speaker's own, not
 * slips, and another form of a Polish word counts as said differently.
 */
export function reviewSentence(sentence: RecitedSentence, lang: Lang, checking: Checking): SentenceReview {
  const gentle = checking === 'gentle'
  const heard = evaluate(sentence.source, [sentence.said], { lang, threshold: 0, gentle })
  // Nothing heard (a sentence skipped untried): every word is left out.
  const ops: OpEntry[] =
    heard.reason === 'empty'
      ? normalize(sentence.source, lang).map((token, sourceIndex) => ({ op: 'missing', source: token.text, sourceIndex }))
      : heard.ops
  const count = (op: OpEntry['op']) => ops.filter((entry) => entry.op === op).length
  const added = count('extra')
  // More than gentle checking forgives: the try failed for them, so they are slips here too.
  const ownWords = gentle && heard.reason !== 'extra'
  return {
    parts: buildDiff(sentence.source, lang, { ...heard, ops }),
    slips: count('missing') + count('wrong') + (ownWords ? 0 : added),
    added,
    ownWords,
    skipped: sentence.status === 'skipped',
  }
}
