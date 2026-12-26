import { describe, expect, it } from 'vitest'
import { isBlockSettled, RECITATIONS_KEPT, recitationsToDrop, recitedSentences, reviewSentence, type RecitedSentence } from './recitation'

const S1 = 'Jestem spokojny i pewny siebie.'
const S2 = 'Idę dalej z odwagą.'
const plan = [{ segmentId: 'a' }, { segmentId: 'b' }, { segmentId: 'a' }]
const content: Record<string, string> = { a: S1, b: S2 }
const contentOf = (id: string) => content[id]
const attempt = (entryIndex: number | undefined, segmentId: string, timestamp: number, transcript: string | undefined, coverage = 1) => ({
  entryIndex,
  segmentId,
  timestamp,
  transcript,
  coverage,
})

describe('isBlockSettled', () => {
  it('is settled once every sentence of the block was said or skipped', () => {
    const entries = [{ status: 'accepted' as const }, { status: 'skipped' as const }, { status: 'pending' as const }]
    expect(isBlockSettled(entries, [0, 1])).toBe(true)
    expect(isBlockSettled(entries, [0, 1, 2])).toBe(false)
    expect(isBlockSettled(entries, [])).toBe(false)
  })
})

describe('recitedSentences (DECISIONS #148)', () => {
  it('keeps each sentence with its last try: the accepted one, or the last before a skip', () => {
    const entries = [
      { status: 'accepted' as const, attempts: 2 },
      { status: 'skipped' as const, attempts: 3 },
    ]
    const attempts = [
      attempt(0, 'a', 1, 'jestem spokojny', 0.4),
      attempt(0, 'a', 2, 'jestem bardzo spokojny i pewny siebie', 1),
      attempt(1, 'b', 3, 'idę', 0.25),
      attempt(1, 'b', 5, 'idę dalej', 0.5),
      attempt(1, 'b', 4, 'idę z', 0.5),
    ]
    expect(recitedSentences([0, 1], plan, entries, contentOf, attempts)).toEqual([
      { source: S1, said: 'jestem bardzo spokojny i pewny siebie', status: 'accepted', coverage: 1, tries: 2 },
      { source: S2, said: 'idę dalej', status: 'skipped', coverage: 0.5, tries: 3 },
    ])
  })

  it('tells apart the same sentence said twice in one session by its place in the plan', () => {
    const entries = [
      { status: 'accepted' as const, attempts: 1 },
      { status: 'accepted' as const, attempts: 1 },
      { status: 'accepted' as const, attempts: 1 },
    ]
    const attempts = [attempt(0, 'a', 1, 'first time'), attempt(1, 'b', 2, 'idę dalej z odwagą'), attempt(2, 'a', 3, 'second time')]
    expect(recitedSentences([2], plan, entries, contentOf, attempts).map((s) => s.said)).toEqual(['second time'])
  })

  it('reads attempts stored before they knew their place by their sentence, and a sentence skipped untried as unsaid', () => {
    const entries = [
      { status: 'accepted' as const, attempts: 1 },
      { status: 'skipped' as const, attempts: 0 },
    ]
    const sentences = recitedSentences([0, 1], plan, entries, contentOf, [attempt(undefined, 'a', 1, 'jestem spokojny i pewny siebie')])
    expect(sentences.map(({ said, status, coverage }) => ({ said, status, coverage }))).toEqual([
      { said: 'jestem spokojny i pewny siebie', status: 'accepted', coverage: 1 },
      { said: '', status: 'skipped', coverage: 0 },
    ])
  })
})

describe('recitationsToDrop', () => {
  it(`keeps the newest ${RECITATIONS_KEPT} of a text`, () => {
    const rows = [3, 1, 6, 2, 5, 4].map((endedAt) => ({ id: `r${endedAt}`, endedAt }))
    expect(recitationsToDrop(rows)).toEqual(['r1'])
    expect(recitationsToDrop(rows.slice(0, 5))).toEqual([])
  })
})

describe('reviewSentence (DECISIONS #148)', () => {
  const said = (text: string, status: RecitedSentence['status'] = 'accepted'): RecitedSentence => ({
    source: S1,
    said: text,
    status,
    coverage: 0,
    tries: 1,
  })

  it('draws a clean sentence with no slips', () => {
    const review = reviewSentence(said('jestem spokojny i pewny siebie'), 'pl', 'gentle')
    expect(review).toMatchObject({ slips: 0, added: 0, skipped: false })
    expect(review.parts.map((p) => p.status)).toEqual(['match', 'match', 'match', 'match', 'match'])
  })

  it('marks words left out and misheard as slips, and words of one\'s own as added, not slips, when gentle', () => {
    const review = reviewSentence(said('jestem bardzo spokojny a pewny'), 'pl', 'gentle')
    expect(review).toMatchObject({ slips: 2, added: 1 })
    expect(review.parts).toEqual([
      { kind: 'source', text: 'Jestem', status: 'match' },
      { kind: 'spoken', text: 'bardzo', status: 'extra' },
      { kind: 'source', text: 'spokojny', status: 'match' },
      { kind: 'source', text: 'i', status: 'wrong' },
      { kind: 'spoken', text: 'a', status: 'wrong' },
      { kind: 'source', text: 'pewny', status: 'match' },
      { kind: 'source', text: 'siebie.', status: 'missing' },
    ])
  })

  it('tells whether the added words are the speaker\u2019s own: gentle, within the allowance', () => {
    expect(reviewSentence(said('jestem bardzo spokojny i pewny siebie'), 'pl', 'gentle')).toMatchObject({ ownWords: true, slips: 0 })
    // Past the allowance (here six words) the last try failed for them: they are slips, as the player said then.
    const tooMany = said('jestem dziś i jutro i zawsze i wszędzie spokojny i pewny siebie', 'skipped')
    expect(reviewSentence(tooMany, 'pl', 'gentle')).toMatchObject({ ownWords: false, slips: 7, added: 7 })
  })

  it('counts an added word as a slip under strict checking', () => {
    expect(reviewSentence(said('jestem bardzo spokojny i pewny siebie'), 'pl', 'strict')).toMatchObject({ slips: 1, added: 1, ownWords: false })
  })

  it('shows another form of a Polish word as said differently when gentle', () => {
    const review = reviewSentence({ ...said('w imię jezusie'), source: 'W imię Jezusa.' }, 'pl', 'gentle')
    expect(review).toMatchObject({ slips: 0 })
    expect(review.parts.at(-1)).toEqual({ kind: 'source', text: 'Jezusa.', status: 'near' })
  })

  it('shows a skipped sentence untried as not said', () => {
    const review = reviewSentence(said('', 'skipped'), 'pl', 'gentle')
    expect(review).toMatchObject({ skipped: true, slips: 5 })
    expect(review.parts.every((p) => p.status === 'missing')).toBe(true)
  })
})

describe('one’s own words in a recitation (DECISIONS #181)', () => {
  it('are left out: nobody listened, so there is nothing to review', () => {
    const plan = [{ segmentId: 'a' }, { segmentId: 'b' }]
    const entries = plan.map(() => ({ status: 'accepted' as const, attempts: 1 }))
    const content = (id: string) => (id === 'a' ? 'Hear my prayer.' : '[… name your request]')
    expect(recitedSentences([0, 1], plan, entries, content, []).map((s) => s.source)).toEqual(['Hear my prayer.'])
  })
})
