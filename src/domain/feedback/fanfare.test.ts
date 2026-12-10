import { describe, expect, it } from 'vitest'
import { FANFARE_QUIPS, FANFARE_TIMING, FANFARE_TRANSITIONS, FANFARE_TUNES, fanfareNotes, fanfarePlan } from './fanfare'

describe('fanfarePlan', () => {
  it('plays a different clip every day, hallelujah and gospel in turn (DECISIONS #159)', () => {
    expect([1, 2, 3, 4].map((day) => fanfarePlan(day).tune)).toEqual(['hallelujah-opening', 'gospel-get-on-board', 'hallelujah-finale', 'gospel-finale'])
    expect(fanfarePlan(5).tune).toBe('hallelujah-opening')
    for (let day = 1; day <= 8; day++) expect(fanfarePlan(day).tune.startsWith(day % 2 ? 'hallelujah' : 'gospel')).toBe(true)
  })

  it('alternates the harp transition by the same count', () => {
    expect([1, 2, 3, 4].map((day) => fanfarePlan(day).transition)).toEqual(['harp-gliss-c', 'harp-gliss-ab', 'harp-gliss-c', 'harp-gliss-ab'])
  })

  it('picks the line of the day from 1 to FANFARE_QUIPS, then starts over', () => {
    expect(fanfarePlan(1).quip).toBe(1)
    expect(fanfarePlan(FANFARE_QUIPS).quip).toBe(FANFARE_QUIPS)
    expect(fanfarePlan(FANFARE_QUIPS + 1).quip).toBe(1)
  })

  it('treats nonsense like the first day', () => {
    for (const odd of [0, -3, Number.NaN, 1.7]) expect(fanfarePlan(odd)).toEqual(fanfarePlan(1))
  })

  it('names only files the sounds script builds', () => {
    expect(FANFARE_TUNES).toHaveLength(4)
    expect(FANFARE_TRANSITIONS).toHaveLength(2)
  })
})

describe('fanfareNotes', () => {
  it('calls three short notes, then holds a major chord', () => {
    const notes = fanfareNotes()
    const [a, b, c, ...chord] = notes
    expect([a, b, c].every((n) => n!.duration < 0.3)).toBe(true)
    expect(chord).toHaveLength(3)
    expect(new Set(chord.map((n) => n.delay)).size).toBe(1)
    expect(chord.every((n) => n.duration >= 1)).toBe(true)
  })

  it('ends about when the music starts, so the brass hands over to it', () => {
    const end = Math.max(...fanfareNotes().map((n) => n.delay + n.duration))
    expect(FANFARE_TIMING.brassAt + end).toBeGreaterThanOrEqual(FANFARE_TIMING.tuneAt)
    expect(FANFARE_TIMING.brassAt + end).toBeLessThanOrEqual(FANFARE_TIMING.tuneAt + 0.3)
  })

  it('stays soft enough to sit under the music', () => {
    expect(fanfareNotes().every((n) => n.gain > 0 && n.gain <= 0.15)).toBe(true)
  })
})
