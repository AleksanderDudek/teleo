import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/schema'
import type { Attempt } from '@/db/types'
import { resetDb } from '@/test/db'
import {
  addSharedPrayer,
  copyTextAsOwn,
  createText,
  deleteUserText,
  getActiveSegments,
  setTextArchived,
  MAX_SEGMENT_WORDS,
  MAX_SEGMENTS,
  MAX_TITLE_LENGTH,
  ownPrayerOf,
  TextValidationError,
  updateText,
  type TextInput,
} from './texts'
import { MAX_PRAYER_CODE } from '@/domain/share/prayerLink'

const input = (segments: string[], extra: Partial<TextInput> = {}): TextInput => ({
  title: 'Moje afirmacje',
  type: 'affirmation',
  lang: 'pl',
  splitMode: 'line',
  segments,
  ...extra,
})

function attemptFor(segmentId: string, textId: string): Attempt {
  return {
    id: `a-${segmentId}`,
    segmentId,
    textId,
    sessionRunId: 'run',
    dayKey: '2026-09-25',
    timestamp: 1,
    coverage: 1,
    extra: 0,
    wrong: 0,
    accepted: true,
    firstTry: true,
    threshold: 0.9,
    engine: 'webspeech',
    durationMs: 1000,
  }
}

beforeEach(resetDb)

describe('createText', () => {
  it('stores the text, its body and ordered segments with word counts', async () => {
    const text = await createText(input(['Jestem spokojny.', 'Idę dalej z odwagą.']), 100)
    expect(text).toMatchObject({ source: 'user', archived: false, body: 'Jestem spokojny.\nIdę dalej z odwagą.', createdAt: 100 })
    const segments = await getActiveSegments(text.id)
    expect(segments.map((s) => [s.order, s.content, s.wordCount])).toEqual([
      [0, 'Jestem spokojny.', 2],
      [1, 'Idę dalej z odwagą.', 4],
    ])
  })

  it('stores what the text is prayed for, keeping only known needs', async () => {
    const text = await createText(input(['Jestem spokojny.'], { needs: ['peace', 'not-a-need', 'peace', 'sleep'] }))
    expect((await db.texts.get(text.id))?.needs).toEqual(['peace', 'sleep'])
    expect((await createText(input(['Jestem spokojny.']))).needs).toEqual([])
  })

  it('joins sentence-mode bodies with spaces', async () => {
    const text = await createText(input(['Pierwsze zdanie tutaj.', 'Drugie zdanie.'], { splitMode: 'sentence' }))
    expect(text.body).toBe('Pierwsze zdanie tutaj. Drugie zdanie.')
  })

  it.each([
    [input(['Ok zdanie.'], { title: '  ' }), 'titleEmpty'],
    [input(['Ok zdanie.'], { title: 'x'.repeat(121) }), 'titleTooLong'],
    [input([]), 'noSegments'],
    [input(Array.from({ length: 151 }, () => 'Jedno zdanie.')), 'tooManySegments'],
    [input([Array.from({ length: 81 }, () => 'słowo').join(' ')]), 'segmentTooLong'],
    [input(['—']), 'segmentEmpty'],
  ])('rejects invalid input (%#)', async (bad, code) => {
    await expect(createText(bad)).rejects.toMatchObject({ code })
    await expect(createText(bad)).rejects.toBeInstanceOf(TextValidationError)
  })
})

describe('updateText', () => {
  it('keeps ids of unchanged segments, archives spoken edits, deletes unspoken ones', async () => {
    const text = await createText(input(['Jestem spokojny.', 'Jestem silny.', 'Jestem wdzięczny.']))
    const [calm, strong, grateful] = await getActiveSegments(text.id)
    await db.attempts.add(attemptFor(strong!.id, text.id))
    await db.textStats.put({ textId: text.id, repetitions: 7, segmentsAccepted: 21, currentDayStreak: 1, bestDayStreak: 1, perfectRuns: 0, consecutiveFirstTry: 0, bestConsecutiveFirstTry: 0, memoryRuns: 0 })

    await updateText(text.id, input(['Jestem wdzięczny.', 'Jestem spokojny.', 'Jestem odważny.']))

    const active = await getActiveSegments(text.id)
    expect(active.map((s) => s.content)).toEqual(['Jestem wdzięczny.', 'Jestem spokojny.', 'Jestem odważny.'])
    expect(active[0]!.id).toBe(grateful!.id)
    expect(active[1]!.id).toBe(calm!.id)
    expect((await db.segments.get(strong!.id))?.archived).toBe(true)
    expect(await db.segments.where('textId').equals(text.id).count()).toBe(4)
    expect((await db.textStats.get(text.id))?.repetitions).toBe(7)
    expect((await db.texts.get(text.id))?.body).toBe('Jestem wdzięczny.\nJestem spokojny.\nJestem odważny.')
  })

  it('archives (never deletes) segments that an unfinished session still needs', async () => {
    const text = await createText(input(['Jestem spokojny.', 'Jestem silny.']))
    const [calm, strong] = await getActiveSegments(text.id)
    await db.sessionRuns.add({
      id: 'run', title: 'T', dayKey: '2026-09-25', startedAt: 0, status: 'partial', cursor: 0, xpEarned: 0, lastActivityAt: 0, mode: 'read',
      plan: [calm!, strong!].map((s, i) => ({ segmentId: s.id, textId: text.id, block: 0, fullText: true, item: 0, ...(i ? {} : {}) })),
      entries: [0, 1].map(() => ({ status: 'pending' as const, attempts: 0, firstTry: false, xp: 0 })),
    })
    await updateText(text.id, input(['Jestem spokojny.', 'Jestem bardzo silny.']))
    expect(await db.segments.get(strong!.id)).toMatchObject({ archived: true, content: 'Jestem silny.' })
  })

  it('keeps the needs when the editor sends none and replaces them when it does', async () => {
    const text = await createText(input(['Jestem spokojny.'], { needs: ['peace'] }))
    expect((await updateText(text.id, input(['Jestem spokojna.']))).needs).toEqual(['peace'])
    expect((await updateText(text.id, input(['Jestem spokojna.'], { needs: ['healing'] }))).needs).toEqual(['healing'])
    expect((await updateText(text.id, input(['Jestem spokojna.'], { needs: [] }))).needs).toEqual([])
  })

  it('refuses to edit builtin texts', async () => {
    await db.texts.add({ id: 'builtin:x', title: 'X', type: 'prayer', lang: 'pl', body: 'A b c.', source: 'builtin', tags: [], archived: false, splitMode: 'sentence', createdAt: 0, updatedAt: 0 })
    await expect(updateText('builtin:x', input(['A b c.']))).rejects.toMatchObject({ code: 'notEditable' })
  })
})

describe('other text operations', () => {
  it('hides and shows a text', async () => {
    const text = await createText(input(['Jestem spokojny.']))
    await setTextArchived(text.id, true)
    expect((await db.texts.get(text.id))?.archived).toBe(true)
  })

  it('copies a text as the user’s own', async () => {
    const original = await createText(input(['Jestem spokojny.', 'Idę dalej.'], { needs: ['peace', 'strength'] }))
    const copy = await copyTextAsOwn(original.id, 'Kopia')
    expect(copy).toMatchObject({ title: 'Kopia', source: 'user', lang: 'pl', needs: ['peace', 'strength'] })
    expect((await getActiveSegments(copy.id)).map((s) => s.content)).toEqual(['Jestem spokojny.', 'Idę dalej.'])
  })

  it('keeps the note of the text it copies, through later edits (DECISIONS #132)', async () => {
    const original = await createText(input(['Jestem spokojny.'], { note: 'Najpierw przeczytaj.' }))
    const copy = await copyTextAsOwn(original.id, 'Kopia')
    expect(copy.note).toBe('Najpierw przeczytaj.')
    await updateText(copy.id, input(['Jestem spokojny i pewny.']))
    expect((await db.texts.get(copy.id))?.note).toBe('Najpierw przeczytaj.')
  })

  it('deletes a user text with its segments, stats, achievements and template items but keeps history', async () => {
    const text = await createText(input(['Jestem spokojny.']))
    const [segment] = await getActiveSegments(text.id)
    await db.attempts.add(attemptFor(segment!.id, text.id))
    await db.textStats.put({ textId: text.id, repetitions: 1, segmentsAccepted: 1, currentDayStreak: 1, bestDayStreak: 1, perfectRuns: 0, consecutiveFirstTry: 1, bestConsecutiveFirstTry: 1, memoryRuns: 0 })
    await db.achievements.add({ key: `text.reps.1:${text.id}`, ruleId: 'text.reps.1', textId: text.id, tier: 'bronze', xp: 50, unlockedAt: 1 })
    await db.achievements.add({ key: 'streak.2', ruleId: 'streak.2', tier: 'bronze', xp: 50, unlockedAt: 1 })
    await db.sessionTemplates.add({ id: 't', name: 'T', pinned: false, items: [{ textId: text.id, repeat: 2 }, { textId: 'other', repeat: 1 }], createdAt: 0, updatedAt: 0, source: 'user', archived: false })

    await deleteUserText(text.id)

    expect(await db.texts.get(text.id)).toBeUndefined()
    expect(await db.segments.where('textId').equals(text.id).count()).toBe(0)
    expect(await db.textStats.get(text.id)).toBeUndefined()
    expect((await db.achievements.toCollection().primaryKeys()).sort()).toEqual(['create.1', 'streak.2'])
    expect((await db.sessionTemplates.get('t'))?.items).toEqual([{ textId: 'other', repeat: 1 }])
    expect(await db.attempts.count()).toBe(1)
  })
})

describe('shared prayers (DECISIONS #149)', () => {
  const prayer = {
    title: 'Modlitwa od przyjaciela',
    lang: 'pl' as const,
    type: 'prayer' as const,
    splitMode: 'sentence' as const,
    sentences: ['Panie, prowadź nas.', 'Amen.'],
    needs: ['peace', 'not-a-need'],
  }

  it('become an own prayer, its needs kept where this version knows them', async () => {
    const { text, added } = await addSharedPrayer(prayer)
    expect(added).toBe(true)
    expect(text).toMatchObject({ source: 'user', title: 'Modlitwa od przyjaciela', type: 'prayer', needs: ['peace'] })
    expect((await getActiveSegments(text.id)).map((s) => s.content)).toEqual(prayer.sentences)
  })

  it('are not added twice: the same words open the prayer already there', async () => {
    const first = await addSharedPrayer(prayer)
    const again = await addSharedPrayer({ ...prayer, needs: undefined })
    expect(again).toEqual({ text: first.text, added: false })
    expect(await db.texts.where('source').equals('user').count()).toBe(1)
  })

  it('travel with what the editor needs', async () => {
    const text = await createText(input(['Jestem spokojny.', 'Idę dalej.'], { note: 'Rano.' }))
    expect(await ownPrayerOf(text.id)).toEqual({
      title: 'Moje afirmacje',
      lang: 'pl',
      type: 'affirmation',
      splitMode: 'line',
      sentences: ['Jestem spokojny.', 'Idę dalej.'],
      note: 'Rano.',
    })
  })

  it('are checked against the editor limits the link codec repeats', () => {
    expect([MAX_TITLE_LENGTH, MAX_SEGMENTS, MAX_SEGMENT_WORDS]).toEqual([120, 150, 80])
    expect(MAX_PRAYER_CODE).toBeGreaterThan(1000)
  })
})
