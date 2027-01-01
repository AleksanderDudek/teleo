import { describe, expect, it } from 'vitest'
import {
  clampDays,
  dayGrid,
  experimentStanding,
  journal,
  lastDay,
  needsRequestStep,
  novenaDayOf,
  presetsFor,
  requestSentence,
  withDayPrayed,
  withNote,
  type Experiment,
} from './rules'

const make = (over: Partial<Experiment> = {}): Experiment => ({
  id: 'e1',
  lang: 'en',
  title: 'Psalm 51',
  intention: 'peace at home',
  prayer: { kind: 'text', textId: 't1' },
  startDay: '2027-01-01',
  days: 7,
  prayed: [],
  notes: {},
  createdAt: 1,
  updatedAt: 1,
  ...over,
})

describe('length', () => {
  it('offers the five presets for an ordinary prayer', () => {
    expect(presetsFor()).toEqual([7, 15, 30, 60, 90])
  })
  it('offers whole rounds for a novena, never past a year', () => {
    expect(presetsFor(9)).toEqual([9, 27, 54, 90])
    expect(presetsFor(54)).toEqual([54, 162, 324])
  })
  it('clamps a custom length to 1–365 whole days', () => {
    expect(clampDays(0)).toBe(1)
    expect(clampDays(12.6)).toBe(13)
    expect(clampDays(9999)).toBe(365)
    expect(clampDays(Number.NaN)).toBe(1)
  })
  it('knows its last day', () => {
    expect(lastDay(make())).toBe('2027-01-07')
  })
})

describe('experimentStanding', () => {
  it('starts on day 1 with nothing prayed or missed', () => {
    expect(experimentStanding(make(), '2027-01-01')).toEqual({ state: 'active', day: 1, prayedToday: false, prayed: 0, missed: 0, left: 6 })
  })
  it('counts a gap for every past day not prayed, never today', () => {
    const e = make({ prayed: ['2027-01-01', '2027-01-03'] })
    expect(experimentStanding(e, '2027-01-04')).toEqual({ state: 'active', day: 4, prayedToday: false, prayed: 2, missed: 1, left: 3 })
  })
  it('knows today is prayed', () => {
    expect(experimentStanding(make({ prayed: ['2027-01-01'] }), '2027-01-01').prayedToday).toBe(true)
  })
  it('is still active on the last day and finished the day after', () => {
    expect(experimentStanding(make(), '2027-01-07')).toMatchObject({ state: 'active', day: 7, left: 0 })
    expect(experimentStanding(make({ prayed: ['2027-01-01'] }), '2027-01-08')).toEqual({ state: 'finished', day: 7, prayedToday: false, prayed: 1, missed: 6, left: 0 })
  })
  it('freezes on the day it was stopped', () => {
    const e = make({ prayed: ['2027-01-01'], stoppedDay: '2027-01-03' })
    expect(experimentStanding(e, '2027-01-20')).toEqual({ state: 'stopped', day: 3, prayedToday: false, prayed: 1, missed: 1, left: 0 })
  })
  it('survives a clock set back before the start', () => {
    expect(experimentStanding(make({ prayed: ['2027-01-01'] }), '2026-12-30')).toMatchObject({ state: 'active', day: 1, prayedToday: true, missed: 0 })
  })
})

describe('withDayPrayed', () => {
  it('adds today once', () => {
    const once = withDayPrayed(make(), '2027-01-02', 50)
    expect(once.prayed).toEqual(['2027-01-02'])
    expect(once.updatedAt).toBe(50)
    expect(withDayPrayed(once, '2027-01-02', 60)).toBe(once)
  })
  it('changes nothing after the period, after a stop, or before the start', () => {
    const e = make()
    expect(withDayPrayed(e, '2027-01-08', 5)).toBe(e)
    expect(withDayPrayed(e, '2026-12-31', 5)).toBe(e)
    const stopped = make({ stoppedDay: '2027-01-02' })
    expect(withDayPrayed(stopped, '2027-01-03', 5)).toBe(stopped)
  })
})

describe('novenaDayOf', () => {
  it('follows the prayers said, not the calendar', () => {
    expect(novenaDayOf(make({ days: 27 }), 9, '2027-01-01')).toBe(1)
    // Two prayed, two days missed: the third day's words are due.
    expect(novenaDayOf(make({ days: 27, prayed: ['2027-01-01', '2027-01-02'] }), 9, '2027-01-05')).toBe(3)
  })
  it('begins again after the last day', () => {
    const prayed = Array.from({ length: 9 }, (_, i) => `2027-01-0${i + 1}`)
    expect(novenaDayOf(make({ days: 27, prayed }), 9, '2027-01-10')).toBe(1)
  })
  it('gives today’s day again once it is prayed', () => {
    expect(novenaDayOf(make({ days: 27, prayed: ['2027-01-01', '2027-01-02'] }), 9, '2027-01-02')).toBe(2)
  })
})

describe('the request step', () => {
  it('follows an ordinary prayer without a moment of its own', () => {
    expect(needsRequestStep({ kind: 'text', textId: 't' }, ['Our Father.', 'Amen.'])).toBe(true)
    expect(needsRequestStep({ kind: 'text', textId: 't' }, ['Our Father.', '[… name your request]'])).toBe(false)
    expect(needsRequestStep({ kind: 'novena', novenaId: 'n' }, ['Our Father.'])).toBe(false)
  })
  it('makes the intention a moment, whatever was typed', () => {
    expect(requestSentence('  peace   at home ', 'your request')).toBe('[… peace at home]')
    expect(requestSentence('healing [for Anna]', 'your request')).toBe('[… healing for Anna]')
    expect(requestSentence('   ', 'your request')).toBe('[… your request]')
    expect(requestSentence('x'.repeat(500), 'your request').length).toBe(200 + '[… ]'.length)
  })
})

describe('notes', () => {
  it('keeps one trimmed note per day and drops an empty one', () => {
    const noted = withNote(make(), '2027-01-01', '  slept well  ', '2027-01-02', 9)
    expect(noted.notes).toEqual({ '2027-01-01': 'slept well' })
    expect(noted.updatedAt).toBe(9)
    expect(withNote(noted, '2027-01-01', '   ', '2027-01-02', 10).notes).toEqual({})
  })
  it('cuts a note at 2000 characters', () => {
    expect(withNote(make(), '2027-01-01', 'a'.repeat(2500), '2027-01-01', 1).notes['2027-01-01']).toHaveLength(2000)
  })
  it('refuses a day ahead, before the start or after the period', () => {
    const e = make()
    expect(withNote(e, '2027-01-03', 'x', '2027-01-02', 1)).toBe(e)
    expect(withNote(e, '2026-12-31', 'x', '2027-01-02', 1)).toBe(e)
    expect(withNote(e, '2027-01-08', 'x', '2027-02-01', 1)).toBe(e)
  })
  it('still takes a note for a past day once the experiment is over', () => {
    expect(withNote(make(), '2027-01-07', 'last', '2027-02-01', 1).notes).toEqual({ '2027-01-07': 'last' })
  })
})

describe('dayGrid and journal', () => {
  const e = make({ days: 5, prayed: ['2027-01-01', '2027-01-03'], notes: { '2027-01-02': 'missed it' } })
  it('marks every day of the period', () => {
    expect(dayGrid(e, '2027-01-04')).toEqual(['prayed', 'missed', 'prayed', 'today', 'ahead'])
    expect(dayGrid(e, '2027-01-09')).toEqual(['prayed', 'missed', 'prayed', 'missed', 'missed'])
  })
  it('leaves days after a stop unmarked', () => {
    expect(dayGrid({ ...e, stoppedDay: '2027-01-03' }, '2027-01-09')).toEqual(['prayed', 'missed', 'prayed', 'ahead', 'ahead'])
  })
  it('lists the days so far, newest first, with their notes', () => {
    expect(journal(e, '2027-01-03')).toEqual([
      { day: '2027-01-03', number: 3, prayed: true, note: '' },
      { day: '2027-01-02', number: 2, prayed: false, note: 'missed it' },
      { day: '2027-01-01', number: 1, prayed: true, note: '' },
    ])
    expect(journal(e, '2027-03-01')).toHaveLength(5)
    expect(journal(e, '2026-12-25')).toEqual([])
  })
})
