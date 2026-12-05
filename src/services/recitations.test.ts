import { beforeEach, describe, expect, it } from 'vitest'
import { builtinTextId } from '@/content'
import { db } from '@/db/schema'
import type { SessionRun } from '@/db/types'
import { resetDb } from '@/test/db'
import { recordAttempt, skipEntry, type Evaluation } from './practice'
import { keepsRecitations, recitationsOfRun, recitationsOfText } from './recitations'
import { seedBuiltins } from './seed'
import { createTemplate, startRun } from './sessions'
import { updateAppSettings } from './settings'

const at = (minute: number) => new Date(2026, 11, 5, 12, minute).getTime()
const said = (transcript: string, accepted = true): Evaluation => ({ accepted, coverage: accepted ? 1 : 0.4, extra: 0, wrong: 0, transcript })
const OUR_FATHER = builtinTextId('pl.ojcze-nasz')
const GLORY_BE = builtinTextId('pl.chwala-ojcu')

let clock = 0
const attempt = (run: SessionRun, entryIndex: number, evaluation: Evaluation) =>
  recordAttempt({ runId: run.id, entryIndex, evaluation, engine: 'webspeech', durationMs: 900, now: at(++clock) })

beforeEach(async () => {
  clock = 0
  await resetDb()
  await updateAppSettings({ uiLang: 'pl', contentFocus: 'both', dayStartHour: 3 })
  await seedBuiltins()
})

describe('the prayer review (DECISIONS #148)', () => {
  it('keeps each sentence of a prayer said in full with what was heard on its last try', async () => {
    const run = await startRun({ kind: 'text', textId: OUR_FATHER }, at(0))
    await attempt(run, 0, said('ojcze', false))
    await attempt(run, 0, said('ojcze nasz dobry któryś jest w niebie'))
    for (let i = 1; i < run.plan.length; i++) {
      expect(await recitationsOfRun(run.id)).toEqual([])
      await attempt(run, i, said(`zdanie ${i}`))
    }
    const [recitation, ...more] = await recitationsOfRun(run.id)
    expect(more).toEqual([])
    expect(recitation).toMatchObject({ textId: OUR_FATHER, sessionRunId: run.id, lang: 'pl', title: 'Ojcze nasz', checking: 'gentle', dayKey: '2026-12-05' })
    expect(recitation?.sentences).toHaveLength(run.plan.length)
    expect(recitation?.sentences[0]).toMatchObject({ said: 'ojcze nasz dobry któryś jest w niebie', status: 'accepted', coverage: 1, tries: 2 })
    expect(recitation?.sentences[0]?.source).toMatch(/^Ojcze nasz/)
    expect(recitation?.sentences.at(-1)).toMatchObject({ said: `zdanie ${run.plan.length - 1}`, tries: 1 })
    // Each attempt knows its place in the plan.
    const attempts = (await db.attempts.where('sessionRunId').equals(run.id).toArray()).sort((a, b) => a.timestamp - b.timestamp)
    expect(attempts.map((a) => a.entryIndex)).toEqual([0, 0, 1, 2, 3])
  })

  it('keeps a prayer gone through with a sentence skipped, also when the skip ends it', async () => {
    const run = await startRun({ kind: 'text', textId: OUR_FATHER }, at(0))
    const last = run.plan.length - 1
    for (let i = 0; i < last; i++) {
      if (i === 1) {
        await attempt(run, 1, said('coś innego', false))
        await skipEntry(run.id, 1, at(++clock))
      } else await attempt(run, i, said(`zdanie ${i}`))
    }
    await skipEntry(run.id, last, at(++clock))
    const [recitation] = await recitationsOfRun(run.id)
    expect(recitation?.sentences.map(({ status, said: heard, tries }) => ({ status, heard, tries }))).toEqual([
      { status: 'accepted', heard: 'zdanie 0', tries: 1 },
      { status: 'skipped', heard: 'coś innego', tries: 1 },
      { status: 'accepted', heard: 'zdanie 2', tries: 1 },
      { status: 'skipped', heard: '', tries: 0 },
    ])
  })

  it('keeps the last five times of a text, the oldest dropped', async () => {
    const template = await createTemplate('Chwała ×7', [{ textId: GLORY_BE, repeat: 7 }])
    const run = await startRun({ kind: 'template', templateId: template.id }, at(0))
    for (let i = 0; i < run.plan.length; i++) await attempt(run, i, said(`raz ${Math.floor(i / 2) + 1}`))
    const kept = await recitationsOfText(GLORY_BE)
    expect(kept).toHaveLength(5)
    // Newest first: the seventh time down to the third.
    expect(kept.map((r) => r.sentences[0]?.said)).toEqual(['raz 7', 'raz 6', 'raz 5', 'raz 4', 'raz 3'])
  })

  it('keeps nothing when transcripts are not saved, and the way of checking it was said under', async () => {
    await updateAppSettings({ saveTranscripts: false })
    const first = await startRun({ kind: 'text', textId: GLORY_BE }, at(0))
    for (let i = 0; i < first.plan.length; i++) await attempt(first, i, said('ok'))
    expect(await recitationsOfText(GLORY_BE)).toEqual([])

    await updateAppSettings({ saveTranscripts: true, checking: 'strict' })
    const second = await startRun({ kind: 'text', textId: GLORY_BE }, at(30))
    for (let i = 0; i < second.plan.length; i++) await attempt(second, i, said('ok'))
    expect(await recitationsOfText(GLORY_BE)).toMatchObject([{ checking: 'strict' }])
  })

  it('never keeps a Bible reading', () => {
    expect(keepsRecitations({ source: 'bible' }, true)).toBe(false)
    expect(keepsRecitations({ source: 'builtin' }, true)).toBe(true)
    expect(keepsRecitations({ source: 'user' }, false)).toBe(false)
  })
})
