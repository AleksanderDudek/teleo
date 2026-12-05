import { COVERAGE_LADDER, compareWords, evaluate, extraAllowance, matchPrefix, normalize, progressOf, removeFillers, type LiveProgress, type MatchResult } from '@/domain/matcher'
import type { Lang } from '@/domain/types'

/** The sentence currently expected in live mode. */
export interface LiveTarget {
  entryIndex: number
  source: string
  /**
   * Coverage it needs now — its rung of the coverage ladder (default: the first). After a rejection the
   * caller sets the same sentence again with the next rung, and the words already heard are checked again.
   */
  threshold?: number
  /**
   * Gentle checking (DECISIONS #146): words of one's own inside the sentence pass, another form of a Polish word
   * counts as said, a fresh start after a slip is not a try, and the overflow waits for the words one may add.
   */
  gentle?: boolean
}

export type LiveEvent =
  | { type: 'progress'; entryIndex: number; progress: LiveProgress; window: string }
  | { type: 'accepted'; entryIndex: number; result: MatchResult; transcript: string }
  | { type: 'rejected'; entryIndex: number; result: MatchResult; transcript: string; cause: 'pause' | 'overflow' | 'restart' }
  /** A short pause in the middle of the sentence: no verdict yet; call `pause('long')` if the quiet lasts. */
  | { type: 'holding'; entryIndex: number }

export interface LiveTracker {
  /** Sets the next expected sentence; words already heard after the last one are checked at once. */
  setTarget(target: LiveTarget | null): LiveEvent[]
  /**
   * Whole transcript of the current recognition (final + interim, best hypothesis) and,
   * optionally, the other hypotheses for the same audio (used when a pause settles a sentence).
   */
  update(transcript: string, alternatives?: readonly string[]): LiveEvent[]
  /**
   * The speaker paused. A short pause settles the sentence (accept, or reject what was said) once the speaker
   * reached its end or what was said already passes; in the middle of a sentence it answers `holding` — a breath, or
   * a moment to read ahead. A long pause settles it whatever it holds.
   */
  pause(length?: 'short' | 'long'): LiveEvent[]
  /** The recogniser restarted: its next transcript starts from an empty string. */
  reset(): void
  /** Forget everything heard so far (e.g. the sentence was skipped). */
  discard(): void
}

export interface LiveTrackerOptions {
  lang: Lang
  /** Reject once the window holds this many more tokens than the sentence without a match. */
  overflowWords?: number
}

/** How many trailing tokens of an accepted sentence may reappear at the start of the next window. */
const TAIL_TOKENS = 3
/** A fresh start must open with this many of the sentence's first words (fewer for a shorter sentence). */
const RESTART_WORDS = 3
/** Raw words of the sentence still ahead of the last one heard, from which a pause counts as mid-sentence. */
const MID_SENTENCE_WORDS = 2
/**
 * A sentence said this fully is taken the moment it is heard. Below it (gentle checking, lower rungs) "passes" and
 * "finished" part ways: the sentence is taken once the speaker is clearly done — the words that follow are not its own,
 * or a pause — so a breath, or a sentence that says its opening again, is not cut short (DECISIONS #133).
 */
const SURE_COVERAGE = 0.9

const splitWords = (text: string) => text.split(/\s+/u).filter(Boolean)

/**
 * Live mode (continuous real-time checking): one growing transcript, many
 * sentences. The tracker remembers how many words earlier sentences consumed,
 * matches the rest (the "window") against the current sentence with a prefix
 * alignment, and hands whatever follows a match to the next sentence. Pure and
 * synchronous — the player feeds it engine events and renders what it returns.
 *
 * Recognisers are not append-only: they revise interim words (the end of the
 * last sentence is re-located by matching it again) and restart on their own
 * (unmatched words are carried over into the next recognition).
 */
export function createLiveTracker(options: LiveTrackerOptions): LiveTracker {
  const { lang, overflowWords = 8 } = options
  /** Unmatched words carried over from recognitions that ended. */
  let carry: string[] = []
  /** Words of the current recognition (best hypothesis) and of its alternatives. */
  let current: string[] = []
  let alternatives: string[][] = []
  /** Words of `carry + current` already assigned to earlier sentences. */
  let consumed = 0
  let target: LiveTarget | null = null
  let previousTail: string[] = []
  /** Where the last accepted sentence started (to re-locate its end after revisions). */
  let lastAccepted: { start: number; source: string; threshold: number; gentle?: boolean; tail: string[] } | null = null

  const allWords = () => (carry.length ? [...carry, ...current] : current)
  const windowText = () => allWords().slice(consumed).join(' ')
  const spokenTokens = (text: string, source: string) =>
    removeFillers(normalize(text, lang), lang, new Set(normalize(source, lang).map((t) => t.text)))

  /** Consumes the whole window (after a verdict) so the next attempt starts clean. */
  const discardWindow = () => {
    consumed = allWords().length
    lastAccepted = null
  }

  const accept = (sentence: LiveTarget, result: MatchResult, transcript: string): LiveEvent[] => {
    previousTail = normalize(sentence.source, lang)
      .slice(-TAIL_TOKENS)
      .map((t) => t.text)
    target = null // the caller decides what comes next (and when)
    return [{ type: 'accepted', entryIndex: sentence.entryIndex, result, transcript }]
  }

  /**
   * The speaker slipped and started the sentence again without pausing: find the
   * last clean fresh start in a window that already contains an error — the
   * sentence's opening words (`RESTART_WORDS` of them, so a word that merely
   * recurs inside a long sentence, such as "and", is not one) followed by no
   * errors — unless the text itself repeats its opening right where the speaker
   * is ("and to every beast…, and to every fowl…"). Returns its raw-word offset, or null.
   */
  const findRestart = (sentence: LiveTarget, window: string): number | null => {
    const sourceTokens = normalize(sentence.source, lang)
    const opening = sourceTokens.slice(0, RESTART_WORDS).map((token) => token.text)
    const [first] = opening
    const gentle = sentence.gentle === true
    if (!first || progressOf(sentence.source, window, lang, gentle).errors === 0) return null
    const raw = splitWords(window)
    const isOpening = (texts: readonly string[]) =>
      texts.length === opening.length && texts.every((text, i) => compareWords(opening[i]!, text) !== 'none')
    // Where the text says its opening words again (raw word offsets in the source).
    const recurrences = sourceTokens
      .filter((_, k) => k > 0 && isOpening(sourceTokens.slice(k, k + opening.length).map((t) => t.text)))
      .map((token) => token.rawStart)
    const continuesText = (start: number) => {
      if (recurrences.length === 0) return false
      const next = progressOf(sentence.source, raw.slice(0, start).join(' '), lang, gentle).lastCovered + 1
      return recurrences.some((at) => Math.abs(at - next) <= MID_SENTENCE_WORDS)
    }
    const starts = spokenTokens(window, sentence.source)
      .filter((token, i) => i > 0 && token.rawStart > 0 && compareWords(first, token.text) !== 'none')
      .map((token) => token.rawStart)
    for (const start of starts.reverse()) {
      const said = spokenTokens(raw.slice(start).join(' '), sentence.source).slice(0, opening.length)
      if (!isOpening(said.map((token) => token.text)) || continuesText(start)) continue
      if (progressOf(sentence.source, raw.slice(start).join(' '), lang, gentle).errors === 0) return start
    }
    return null
  }

  /**
   * The speaker stopped well before the end of the sentence (by the words heard, and by how many were said; gentle,
   * words of one's own are not counted among them).
   */
  const midSentence = (sentence: LiveTarget, window: string): boolean => {
    const { covered, lastCovered, added } = progressOf(sentence.source, window, lang, sentence.gentle)
    const heard = spokenTokens(window, sentence.source).length - (sentence.gentle ? added : 0)
    return lastCovered < covered.length - MID_SENTENCE_WORDS && heard < normalize(sentence.source, lang).length - 1
  }

  const thresholdOf = (sentence: LiveTarget) => sentence.threshold ?? COVERAGE_LADDER[0]

  /** Whether a passing prefix ends the sentence now: said in full enough, or followed by words that are not its own. */
  const isFinished = (sentence: LiveTarget, window: string, consumedRawWords: number, coverage: number): boolean => {
    if (coverage >= SURE_COVERAGE) return true
    const raw = splitWords(window)
    if (consumedRawWords >= raw.length) return false
    const said = (text: string) => progressOf(sentence.source, text, lang, sentence.gentle).covered.filter(Boolean).length
    return said(window) <= said(raw.slice(0, consumedRawWords).join(' '))
  }

  const check = (): LiveEvent[] => {
    const sentence = target
    if (!sentence) return []
    const window = windowText()
    const tailBefore = previousTail
    const threshold = thresholdOf(sentence)
    const { gentle } = sentence
    const match = window ? matchPrefix(sentence.source, window, { lang, threshold, gentle, previousTail: tailBefore }) : null
    if (match && isFinished(sentence, window, match.consumedRawWords, match.result.coverage)) {
      lastAccepted = { start: consumed, source: sentence.source, threshold, gentle, tail: tailBefore }
      consumed += match.consumedRawWords
      return accept(sentence, match.result, match.result.transcript)
    }

    const restart = window ? findRestart(sentence, window) : null
    if (restart !== null) {
      const slip = splitWords(window).slice(0, restart).join(' ')
      // Words carried over a recogniser restart are an interruption, not the speaker's slip.
      const interrupted = consumed + restart <= carry.length
      consumed += restart
      lastAccepted = null
      // Gentle checking forgives a fresh start: the slip is dropped, not counted as a try (DECISIONS #146).
      if (interrupted || gentle) return check()
      const result = evaluate(sentence.source, [slip], { lang, threshold })
      // Words before a clean start that hold nothing of the sentence ("okay", a word to someone else) are not a try.
      if (result.coverage === 0) return check()
      return [{ type: 'rejected', entryIndex: sentence.entryIndex, result, transcript: slip, cause: 'restart' }, ...check()]
    }

    const sourceTokens = normalize(sentence.source, lang).length
    const heard = spokenTokens(window, sentence.source)
    // Gentle, the words one may add are not overflow (DECISIONS #146).
    if (heard.length > sourceTokens + Math.max(overflowWords, gentle ? extraAllowance(sourceTokens) : 0)) {
      const result = evaluate(sentence.source, [window], { lang, threshold, gentle })
      discardWindow()
      // A run of one's own words longer than a prefix may hold, still within the allowance: settled as a pause would.
      if (result.accepted) return accept(sentence, result, result.transcript)
      return [{ type: 'rejected', entryIndex: sentence.entryIndex, result, transcript: window, cause: 'overflow' }]
    }
    return [{ type: 'progress', entryIndex: sentence.entryIndex, progress: progressOf(sentence.source, window, lang, gentle), window }]
  }

  return {
    setTarget(next) {
      target = next
      return check()
    },

    update(transcript, others = []) {
      current = splitWords(transcript)
      alternatives = others.map(splitWords)
      const words = allWords()
      // Interim words get revised ("I am" → "I'm"): find where the last sentence ends now.
      if (lastAccepted && lastAccepted.start >= carry.length) {
        const again = matchPrefix(lastAccepted.source, words.slice(lastAccepted.start).join(' '), {
          lang,
          threshold: lastAccepted.threshold,
          gentle: lastAccepted.gentle,
          previousTail: lastAccepted.tail,
        })
        if (again) consumed = lastAccepted.start + again.consumedRawWords
      }
      // Hypotheses can also shrink; never point past the end of what is heard now.
      consumed = Math.min(consumed, words.length)
      return check()
    },

    pause(length = 'short') {
      const sentence = target
      if (!sentence) return []
      const window = windowText()
      if (spokenTokens(window, sentence.source).length === 0) return []
      // Other hypotheses for the same audio, and the words after a recogniser restart alone
      // (the speaker may have started over when recognition was interrupted).
      const windows = [
        window,
        ...alternatives.map((words) => [...carry, ...words].slice(consumed).join(' ')),
        ...(consumed < carry.length ? [current.join(' ')] : []),
      ].filter(Boolean)
      // A plain evaluation also accepts a long sentence whose final word was dropped,
      // which the prefix rule deliberately waits on while the speaker might continue.
      const result = evaluate(sentence.source, windows, { lang, threshold: thresholdOf(sentence), gentle: sentence.gentle })
      // Nothing is settled yet: the words stay in the window for the rest of the sentence.
      // A pass below 90 % in the middle of the sentence waits too: the rest of it may follow the breath.
      const settled = result.accepted && result.coverage >= SURE_COVERAGE
      if (!settled && length === 'short' && midSentence(sentence, window)) return [{ type: 'holding', entryIndex: sentence.entryIndex }]
      discardWindow()
      if (result.accepted) return accept(sentence, result, result.transcript)
      return [{ type: 'rejected', entryIndex: sentence.entryIndex, result, transcript: window, cause: 'pause' }]
    },

    reset() {
      carry = allWords().slice(consumed)
      current = []
      alternatives = []
      consumed = 0
      lastAccepted = null
    },

    discard() {
      discardWindow()
    },
  }
}
