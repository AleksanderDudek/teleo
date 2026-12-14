import { describe, expect, it } from 'vitest'
import type { TFunction } from 'i18next'
import { FANFARE_QUIPS } from '@/domain/feedback/fanfare'
import { BIBLE_SECTIONS } from '@/domain/bible/books'
import { ACHIEVEMENT_RULES, MILESTONE_QUIPS, quipsForSection } from '@/domain/gamification'
import { achievementDescription, achievementName, achievementQuip } from './dynamic'
import en from './en.json'
import pl from './pl.json'

/** Rules with strings of their own; the generated ones (DECISIONS #165) share pattern copy. */
const HANDCRAFTED = ACHIEVEMENT_RULES.filter((rule) => rule.family === undefined)
const GENERATED_QUIPS = [
  ...Array.from({ length: MILESTONE_QUIPS }, (_, i) => `achievements.milestone.quips.${i + 1}`),
  ...BIBLE_SECTIONS.flatMap((section) => Array.from({ length: quipsForSection(section.books.length) }, (_, i) => `achievements.bibleBook.quips.${section.id}.${i + 1}`)),
]

const lookup = (dict: unknown, path: string) =>
  path.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], dict)

describe('runtime translation keys', () => {
  it('has every fanfare line in both languages', () => {
    for (const dict of [en, pl]) {
      for (let n = 1; n <= FANFARE_QUIPS; n++) expect(typeof lookup(dict, `fanfare.quips.${n}`)).toBe('string')
    }
  })

  it('every achievement rule has a name, a description and a quip in both languages', () => {
    const missing = HANDCRAFTED.flatMap((rule) =>
      [en, pl].flatMap((dict, i) =>
        ['name', 'desc', 'quip'].filter((field) => typeof lookup(dict, `achievements.${rule.id}.${field}`) !== 'string').map((f) => `${i ? 'pl' : 'en'}:${rule.id}.${f}`),
      ),
    )
    expect(missing).toEqual([])
  })

  it('keeps names to 32 characters and quips to 90 (one line on a phone)', () => {
    const tooLong = HANDCRAFTED.flatMap((rule) =>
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
    const offending = HANDCRAFTED.flatMap((rule) =>
      ['name', 'quip'].map((field) => lookup(pl, `achievements.${rule.id}.${field}`) as string).filter((text) => gendered.test(text)),
    )
    expect(offending).toEqual([])
    expect(GENERATED_QUIPS.map((key) => lookup(pl, key) as string).filter((text) => gendered.test(text))).toEqual([])
  })

  it('has the pattern copy of the generated achievements, quips one line long (DECISIONS #165)', () => {
    for (const dict of [en, pl]) {
      expect(typeof lookup(dict, 'achievements.milestone.name')).toBe('string')
      expect(typeof lookup(dict, 'achievements.milestone.desc_other')).toBe('string')
      expect(typeof lookup(dict, 'achievements.bibleBook.desc')).toBe('string')
      const quips = GENERATED_QUIPS.map((key) => [key, lookup(dict, key)] as const)
      expect(quips.filter(([, quip]) => typeof quip !== 'string').map(([key]) => key)).toEqual([])
      expect(quips.filter(([, quip]) => (quip as string).length > 90).map(([, quip]) => quip)).toEqual([])
    }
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

describe('copy of generated achievements (DECISIONS #165)', () => {
  const t = ((key: string, options?: Record<string, unknown>) => (options && 'count' in options ? `${key}|${String(options.count)}` : key)) as unknown as TFunction

  it('names a sentence milestone by its count and takes turns with the quips', () => {
    expect(achievementName(t, 'sentences.1250')).toBe('achievements.milestone.name|1250')
    expect(achievementDescription(t, 'sentences.1250')).toBe('achievements.milestone.desc|1250')
    expect(achievementQuip(t, 'sentences.10')).toBe('achievements.milestone.quips.1')
    expect(achievementQuip(t, 'sentences.25')).toBe('achievements.milestone.quips.2')
    expect(achievementQuip(t, 'sentences.1050')).toBe('achievements.milestone.quips.3')
  })

  it('keeps the named milestones on their own strings', () => {
    expect(achievementName(t, 'total.1000')).toBe('achievements.total.1000.name')
  })

  it('names a book by its title and quips by its division', () => {
    expect(achievementName(t, 'bible.book.GEN')).toBe('bible.books.GEN')
    expect(achievementDescription(t, 'bible.book.GEN')).toBe('achievements.bibleBook.desc')
    expect(achievementQuip(t, 'bible.book.GEN')).toBe('achievements.bibleBook.quips.law.1')
    expect(achievementQuip(t, 'bible.book.NUM')).toBe('achievements.bibleBook.quips.law.1')
    expect(achievementQuip(t, 'bible.book.REV')).toBe('achievements.bibleBook.quips.prophecy.1')
    expect(achievementQuip(t, 'bible.book.JHN')).toBe('achievements.bibleBook.quips.gospels.1')
  })
})
