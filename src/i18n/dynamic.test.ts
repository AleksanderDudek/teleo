import { describe, expect, it } from 'vitest'
import type { TFunction } from 'i18next'
import { FANFARE_QUIPS } from '@/domain/feedback/fanfare'
import { ACHIEVEMENT_RULES } from '@/domain/gamification'
import { achievementQuip } from './dynamic'
import en from './en.json'
import pl from './pl.json'

const lookup = (dict: unknown, path: string) =>
  path.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], dict)

describe('runtime translation keys', () => {
  it('has every fanfare line in both languages', () => {
    for (const dict of [en, pl]) {
      for (let n = 1; n <= FANFARE_QUIPS; n++) expect(typeof lookup(dict, `fanfare.quips.${n}`)).toBe('string')
    }
  })

  it('every achievement rule has a name, a description and a quip in both languages', () => {
    const missing = ACHIEVEMENT_RULES.flatMap((rule) =>
      [en, pl].flatMap((dict, i) =>
        ['name', 'desc', 'quip'].filter((field) => typeof lookup(dict, `achievements.${rule.id}.${field}`) !== 'string').map((f) => `${i ? 'pl' : 'en'}:${rule.id}.${f}`),
      ),
    )
    expect(missing).toEqual([])
  })

  it('keeps names to 32 characters and quips to 90 (one line on a phone)', () => {
    const tooLong = ACHIEVEMENT_RULES.flatMap((rule) =>
      [en, pl].flatMap((dict) => {
        const name = lookup(dict, `achievements.${rule.id}.name`) as string
        const quip = lookup(dict, `achievements.${rule.id}.quip`) as string
        return [...(name.length > 32 ? [name] : []), ...(quip.length > 90 ? [quip] : [])]
      }),
    )
    expect(tooLong).toEqual([])
  })

  it('uses no gendered past forms in Polish names and quips: everyone shares them (DECISIONS #158)', () => {
    const gendered = /(łeś|łaś|łem|łam)(?!\p{L})/u
    const offending = ACHIEVEMENT_RULES.flatMap((rule) =>
      ['name', 'quip'].map((field) => lookup(pl, `achievements.${rule.id}.${field}`) as string).filter((text) => gendered.test(text)),
    )
    expect(offending).toEqual([])
  })

  it('names levels 1–20 in both languages', () => {
    for (const dict of [en, pl]) {
      for (let level = 1; level <= 20; level++) expect(typeof lookup(dict, `levelNames.${level}`)).toBe('string')
    }
  })
})

describe('achievementQuip', () => {
  it("reads the rule's quip key", () => {
    const t = ((key: string) => key) as unknown as TFunction
    expect(achievementQuip(t, 'streak.40')).toBe('achievements.streak.40.quip')
  })
})
