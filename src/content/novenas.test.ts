import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { nextStart } from '@/domain/novena/calendar'
import { daySentences, novenaDays } from '@/domain/novena/progress'
import type { NovenaEntry, NovenaFile } from '@/domain/novena/types'
import { MAX_SEGMENTS_PER_TEXT, MAX_WORDS_PER_SEGMENT } from '@/domain/segmenter'
import { addDays } from '@/domain/time/dayKey'
import { countWords } from '@/domain/text/countWords'
import { isOwnWords } from '@/domain/text/ownWords'
import { LANGS, type Lang } from '@/domain/types'
import { loadNovenaIndex } from './novenas'

const root = join(process.cwd(), 'public/novenas')
const filesOf = (lang: Lang) => readdirSync(join(root, lang)).map((name) => name.replace(/\.json$/, '')).sort()
const read = (lang: Lang, id: string) => JSON.parse(readFileSync(join(root, lang, `${id}.json`), 'utf8')) as NovenaFile
const forms = ['m', 'f', 'n'] as const

describe('the novenas (DECISIONS #182)', async () => {
  const index: Record<Lang, NovenaEntry[]> = { pl: await loadNovenaIndex('pl'), en: await loadNovenaIndex('en') }

  it('have the same ids and lengths in both languages, a file for each, and titles of their own', () => {
    const ids = index.en.map((entry) => entry.id)
    expect(index.pl.map((entry) => entry.id)).toEqual(ids)
    expect(index.pl.map((entry) => entry.days)).toEqual(index.en.map((entry) => entry.days))
    for (const lang of LANGS) {
      expect(filesOf(lang)).toEqual([...ids].sort())
      expect(new Set(index[lang].map((entry) => entry.title)).size).toBe(ids.length)
    }
    // A living author's text, left out on purpose.
    expect(ids).not.toContain('litany-of-trust')
  })

  it('begin on real days', () => {
    const dates = index.en.flatMap(({ start }) => (start ? [nextStart(start, '2026-01-01')] : []))
    expect(dates.length).toBeGreaterThan(300)
    // A date that does not exist (February 30) would come back as another day.
    expect(dates.filter((day) => addDays(day, 0) !== day)).toEqual([])
  })

  it.each(LANGS)('can be spoken: every day within the limits, no digits, no loose brackets (%s)', (lang) => {
    const problems: string[] = []
    for (const entry of index[lang]) {
      const file = read(lang, entry.id)
      if (file.id !== entry.id || file.lang !== lang || file.title !== entry.title || novenaDays(file) !== entry.days) problems.push(`${entry.id}: index differs`)
      const used = new Set(typeof file.days === 'number' ? [0] : file.days)
      if (used.size !== file.texts.length) problems.push(`${entry.id}: unused or missing texts`)
      file.texts.forEach((_, at) => {
        const day = typeof file.days === 'number' ? 1 : file.days.indexOf(at) + 1
        for (const form of forms) {
          const sentences = daySentences(file, day, form)
          if (sentences.length === 0 || sentences.length > MAX_SEGMENTS_PER_TEXT) problems.push(`${entry.id}/${day}: ${sentences.length} sentences`)
          for (const sentence of sentences) {
            const words = countWords(sentence)
            if (words === 0 || words > MAX_WORDS_PER_SEGMENT) problems.push(`${entry.id}/${day}: ${words} words: ${sentence.slice(0, 40)}`)
            if (/\d/.test(sentence)) problems.push(`${entry.id}/${day}: digits: ${sentence.slice(0, 60)}`)
            if (/[[\]]/.test(sentence) && !isOwnWords(sentence)) problems.push(`${entry.id}/${day}: brackets: ${sentence.slice(0, 60)}`)
          }
        }
      })
    }
    expect(problems).toEqual([])
  })
})
