import { describe, expect, it } from 'vitest'
import { composeDraft, groupByText, isComposedDraft, moveItem, savedFor, type SavedSentence } from './sentences'

const row = (patch: Partial<SavedSentence> & Pick<SavedSentence, 'id' | 'textId' | 'content'>): SavedSentence => ({
  segmentId: `seg:${patch.id}`,
  order: 0,
  lang: 'pl',
  type: 'prayer',
  title: 'Modlitwa',
  createdAt: 0,
  ...patch,
})

describe('savedFor', () => {
  const saved = [row({ id: 'a', textId: 't1', segmentId: 's1', content: 'Panie, prowadź mnie.' })]

  it('finds a sentence saved by its id', () => {
    expect(savedFor(saved, 't1', { id: 's1', content: 'Panie, prowadź mnie.' })?.id).toBe('a')
  })

  it('finds it by its words after a re-seed or an edit gave it a new id, spacing aside', () => {
    expect(savedFor(saved, 't1', { id: 's9', content: ' Panie,  prowadź mnie. ' })?.id).toBe('a')
  })

  it('does not take the same words of another text, nor other words', () => {
    expect(savedFor(saved, 't2', { id: 's1x', content: 'Panie, prowadź mnie.' })).toBeUndefined()
    expect(savedFor(saved, 't1', { id: 's2', content: 'Panie, prowadź nas.' })).toBeUndefined()
  })
})

describe('groupByText', () => {
  it('puts the text saved from most recently first, each text’s sentences in its own order', () => {
    const groups = groupByText([
      row({ id: 'a', textId: 't1', content: 'drugie', order: 1, createdAt: 10, title: 'Pierwsza' }),
      row({ id: 'b', textId: 't2', content: 'jedyne', order: 4, createdAt: 30, title: 'Druga' }),
      row({ id: 'c', textId: 't1', content: 'pierwsze', order: 0, createdAt: 20, title: 'Pierwsza' }),
    ])
    expect(groups.map((group) => [group.textId, group.title, group.sentences.map((s) => s.content)])).toEqual([
      ['t2', 'Druga', ['jedyne']],
      ['t1', 'Pierwsza', ['pierwsze', 'drugie']],
    ])
  })

  it('names a group by the text’s title now when it still has one, else by the title kept when saved', () => {
    const groups = groupByText([row({ id: 'a', textId: 't1', content: 'x', title: 'Stary' })], (id) => (id === 't1' ? 'Nowy' : undefined))
    expect(groups[0]?.title).toBe('Nowy')
    expect(groupByText([row({ id: 'a', textId: 'gone', content: 'x', title: 'Stary' })], () => undefined)[0]?.title).toBe('Stary')
  })
})

describe('composeDraft', () => {
  it('keeps the chosen sentences in the chosen order, one per line, so none is split or joined', () => {
    const draft = composeDraft(
      [row({ id: 'b', textId: 't2', content: 'Daj mi pokój' }), row({ id: 'a', textId: 't1', content: 'Panie, prowadź mnie.' })],
      'pl',
    )
    expect(draft).toEqual({ type: 'prayer', lang: 'pl', splitMode: 'line', segments: ['Daj mi pokój', 'Panie, prowadź mnie.'] })
  })

  it('is an affirmation when every sentence comes from one, else a prayer', () => {
    const affirmations = [row({ id: 'a', textId: 't1', content: 'Jestem spokojny.', type: 'affirmation' })]
    expect(composeDraft(affirmations, 'pl').type).toBe('affirmation')
    expect(composeDraft([...affirmations, row({ id: 'b', textId: 't2', content: 'Amen.' })], 'pl').type).toBe('prayer')
  })

  it('travels in the router state and is checked when it arrives', () => {
    expect(isComposedDraft(composeDraft([row({ id: 'a', textId: 't1', content: 'Amen.' })], 'en'))).toBe(true)
    expect(isComposedDraft(null)).toBe(false)
    expect(isComposedDraft({ type: 'prayer', lang: 'de', splitMode: 'line', segments: ['x'] })).toBe(false)
    expect(isComposedDraft({ type: 'prayer', lang: 'pl', splitMode: 'line', segments: [1] })).toBe(false)
    expect(isComposedDraft({ type: 'prayer', lang: 'pl', splitMode: 'line', segments: [] })).toBe(false)
  })
})

describe('moveItem', () => {
  it('moves one item up or down, and leaves the list as it is at either end', () => {
    expect(moveItem(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b'])
    expect(moveItem(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c'])
    expect(moveItem(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c'])
    expect(moveItem(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c'])
  })
})
