import type { Checking, Lang } from '@/domain/types'
import { align, type AlignOptions } from './align'
import { removeFillers } from './fillers'
import { normalize } from './normalize'
import type { EvaluateOptions, MatchOp, MatchResult, OpEntry, RejectReason } from './types'

/**
 * The coverage ladder (owner request 2026-09-27; replaces spec §6.1's 95 % and the §6.4 modes): the
 * words a sentence needs on its first try, its second, and its third and every later one.
 */
export const COVERAGE_LADDER = [0.9, 0.8, 0.7] as const

/**
 * The ways of checking (DECISIONS #133): gentle — the default — needs 60 % of the words on every try; strict climbs
 * down the coverage ladder. Either way the points follow the words actually said.
 */
export const CHECKING_LADDERS: Record<Checking, readonly number[]> = { gentle: [0.6], strict: COVERAGE_LADDER }

/** The coverage the next try of a sentence needs after `failedTries` rejected ones. */
export function coverageNeeded(failedTries: number, checking: Checking): number {
  const ladder = CHECKING_LADDERS[checking]
  const rung = Math.min(Math.max(0, Math.floor(failedTries)), ladder.length - 1)
  return ladder[rung] ?? COVERAGE_LADDER[0]
}

/**
 * How many words of one's own a gentle try may hold (DECISIONS #146): as many as the sentence has, and at least six.
 * Unlimited additions would let any long talk pass a short sentence.
 */
export function extraAllowance(sourceWords: number): number {
  return Math.max(6, sourceWords)
}

/** The alignment a way of checking reads: gentle checking in Polish takes another form of a word as said (#146). */
export function alignOptions(lang: Lang, gentle: boolean | undefined): AlignOptions {
  return { inflections: gentle === true && lang === 'pl' }
}

/** The verdict on one alignment, before it is tagged with its alternative and text. */
export type Verdict = Omit<MatchResult, 'bestAlternativeIndex' | 'transcript'>

interface Candidate {
  result: MatchResult
  cost: number
}

function unmatched(reason: 'empty' | 'emptySource', sourceWords: number, threshold: number): MatchResult {
  return {
    accepted: false,
    coverage: 0,
    matched: 0,
    near: 0,
    missing: 0,
    extra: 0,
    wrong: 0,
    ops: [],
    bestAlternativeIndex: -1,
    sourceWords,
    threshold,
    reason,
    transcript: '',
  }
}

/**
 * The first failed condition, in the order the user should fix them; null = accepted. A misheard
 * (wrong) word only lowers coverage: recognisers write words said differently. `allowedExtra` words
 * of one's own pass (gentle checking, DECISIONS #146; none otherwise).
 */
function rejectReason(extra: number, covered: boolean, allowedExtra: number): RejectReason | null {
  if (extra > allowedExtra) return 'extra'
  return covered ? null : 'coverage'
}

/**
 * Fewest matched + near words that reach the coverage threshold. `threshold` is
 * read as whole percent, so 19 of 20 words is exactly 95%.
 */
export function requiredCoverage(sourceWords: number, threshold: number): number {
  return Math.ceil((Math.round(threshold * 100) * sourceWords) / 100)
}

/**
 * Counts and acceptance (spec §6.1, §6.4) of one alignment of the whole source; up to `allowedExtra`
 * added words pass (see `extraAllowance`).
 */
export function verdictOf(ops: OpEntry[], sourceWords: number, threshold: number, allowedExtra = 0): Verdict {
  const count = (op: MatchOp) => ops.filter((entry) => entry.op === op).length
  const matched = count('match')
  const near = count('near')
  const extra = count('extra')
  const wrong = count('wrong')
  const covered = matched + near >= requiredCoverage(sourceWords, threshold)
  const reason = rejectReason(extra, covered, allowedExtra)
  return {
    accepted: reason === null,
    coverage: (matched + near) / sourceWords,
    matched,
    near,
    missing: count('missing'),
    extra,
    wrong,
    ops,
    sourceWords,
    threshold,
    reason,
  }
}

/**
 * Accepted first, then higher coverage (compared as word counts: every
 * alternative shares the source length), fewer extra + wrong words, lower cost.
 */
function isBetter(a: Candidate, b: Candidate): boolean {
  if (a.result.accepted !== b.result.accepted) return a.result.accepted
  const coveredA = a.result.matched + a.result.near
  const coveredB = b.result.matched + b.result.near
  if (coveredA !== coveredB) return coveredA > coveredB
  const errorsA = a.result.extra + a.result.wrong
  const errorsB = b.result.extra + b.result.wrong
  if (errorsA !== errorsB) return errorsA < errorsB
  return a.cost < b.cost
}

/**
 * Decides whether one utterance says the source sentence (spec §6.1): at least
 * `threshold` of the source words spoken, in order (by default the first rung of the
 * coverage ladder), and no word outside the source — or, `gentle`, no more of them
 * than `extraAllowance` (DECISIONS #146). Every
 * recognition alternative is scored and the best one is reported; on a full tie
 * the earlier (more confident) alternative wins.
 */
export function evaluate(
  source: string,
  alternatives: readonly string[],
  options: EvaluateOptions,
): MatchResult {
  const { lang, threshold = COVERAGE_LADDER[0], gentle } = options
  const sourceWords = normalize(source, lang).map((token) => token.text)
  if (sourceWords.length === 0) return unmatched('emptySource', 0, threshold)

  const allowedExtra = gentle ? extraAllowance(sourceWords.length) : 0
  const aligning = alignOptions(lang, gentle)
  const keep = new Set(sourceWords)
  let best: Candidate | undefined
  for (const [index, transcript] of alternatives.entries()) {
    const spoken = removeFillers(normalize(transcript, lang), lang, keep).map((token) => token.text)
    if (spoken.length === 0) continue
    const { ops, cost } = align(sourceWords, spoken, lang, aligning)
    const verdict = verdictOf(ops, sourceWords.length, threshold, allowedExtra)
    const candidate = { result: { ...verdict, bestAlternativeIndex: index, transcript }, cost }
    if (!best || isBetter(candidate, best)) best = candidate
  }
  return best?.result ?? unmatched('empty', sourceWords.length, threshold)
}
