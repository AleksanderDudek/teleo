import { describe, expect, it } from 'vitest'
import { RETIRED_BUILTIN_SESSIONS, RETIRED_BUILTIN_TEXTS } from '@/domain/backup/retired'
import { MAX_SEGMENTS_PER_TEXT } from '@/domain/segmenter'
import { MAX_SESSION_SEGMENTS } from '@/domain/session'
import { countWords } from '@/domain/text/countWords'
import { NEED_IDS, needsOf } from '@/domain/text/needs'
import { isOwnWords } from '@/domain/text/ownWords'
import { BUILTIN_SESSIONS, builtinSegments, CORE_TEXTS, expandLibraryText, loadBuiltinTexts, type LibraryTextDef } from './index'

const FORMS = ['m', 'f', 'n'] as const
const BUILTIN_TEXTS = await loadBuiltinTexts()

describe('builtin content', () => {
  it('has unique keys with a language prefix', () => {
    const keys = [...BUILTIN_TEXTS.map((t) => t.key), ...BUILTIN_SESSIONS.map((s) => s.key)]
    expect(new Set(keys).size).toBe(keys.length)
    for (const def of [...BUILTIN_TEXTS, ...BUILTIN_SESSIONS]) expect(def.key.startsWith(`${def.lang}.`)).toBe(true)
  })

  it('defines valid literal fields', () => {
    for (const def of BUILTIN_TEXTS) {
      expect(['pl', 'en']).toContain(def.lang)
      expect(['affirmation', 'prayer', 'text']).toContain(def.type)
      expect(['sentence', 'line']).toContain(def.splitMode)
      expect(def.title.trim()).not.toBe('')
    }
  })

  it('gives every text segments (or three equally long grammatical variants)', () => {
    const problems = BUILTIN_TEXTS.flatMap((def) => {
      if (!def.variants) return def.segments?.length ? [] : [`${def.key}: no segments`]
      const lengths = new Set(FORMS.map((form) => def.variants?.[form].length))
      return [
        ...(def.lang === 'pl' ? [] : [`${def.key}: variants are Polish-only`]),
        ...(lengths.size === 1 ? [] : [`${def.key}: variant lengths differ`]),
      ]
    })
    expect(problems).toEqual([])
  })

  it('keeps segments speakable: 3–40 words, no digits (spec §7.2)', () => {
    const problems = BUILTIN_TEXTS.flatMap((def) =>
      FORMS.flatMap((form) =>
        builtinSegments(def, form).flatMap((segment) => {
          const words = countWords(segment)
          return words < 3 || words > 40 || /\d/.test(segment) ? [`${def.key}/${form}: ${segment}`] : []
        }),
      ),
    )
    expect(problems).toEqual([])
  })

  it('says what every text is for: one to three known needs, every need used (DECISIONS #125)', () => {
    const problems = BUILTIN_TEXTS.flatMap((def) =>
      def.needs.length >= 1 && def.needs.length <= 3 && needsOf(def).length === def.needs.length ? [] : [def.key],
    )
    expect(problems).toEqual([])
    const used = new Set(BUILTIN_TEXTS.flatMap((def) => def.needs))
    expect(NEED_IDS.filter((need) => !used.has(need))).toEqual([])
  })

  it('bundles the core texts and loads the prayer library apart (DECISIONS #126)', () => {
    expect(BUILTIN_TEXTS.slice(0, CORE_TEXTS.length)).toEqual(CORE_TEXTS)
    expect(CORE_TEXTS.some((def) => def.key.includes('.life-'))).toBe(false)
  })

  it('pairs every library prayer with its Polish translation, sentence for sentence (DECISIONS #126)', () => {
    const byKey = new Map(BUILTIN_TEXTS.map((def) => [def.key, def]))
    const library = BUILTIN_TEXTS.slice(CORE_TEXTS.length)
    const english = library.filter((def) => def.lang === 'en')
    expect(english.length).toBeGreaterThan(150)
    expect(library.filter((def) => def.lang === 'pl')).toHaveLength(english.length)
    const problems = english.flatMap((en) => {
      const pl = byKey.get(en.key.replace(/^en\./, 'pl.'))
      if (!pl) return [`${en.key}: no Polish pair`]
      return [
        ...(builtinSegments(pl, 'n').length === builtinSegments(en, 'n').length ? [] : [`${en.key}: sentence count`]),
        ...(pl.needs.join() === en.needs.join() ? [] : [`${en.key}: needs differ`]),
        ...(pl.type === en.type && pl.tags.length === en.tags.length ? [] : [`${en.key}: type or tags`]),
        ...(Boolean(pl.note) === Boolean(en.note) ? [] : [`${en.key}: note in one language only`]),
      ]
    })
    expect(problems).toEqual([])
  })

  it('names no preacher or teaching series in a key, a title, a tag, a note or a sentence (DECISIONS #134)', () => {
    // Biblical names (Elijah — Eliasz, Elias in the KJV) stay: only the people and series the library came from are out.
    const named = /lovy|ceroń|demony burzące|demolishing demons|olukoya|dunamis|nigeria|mountain of fire and miracles/i
    expect(BUILTIN_TEXTS.filter((def) => named.test(JSON.stringify(def))).map((def) => def.key)).toEqual([])
  })

  it('keeps what is read before praying apart from what is said (DECISIONS #132)', () => {
    const problems = BUILTIN_TEXTS.flatMap((def) => [
      ...(def.note === undefined || (def.note.trim() !== '' && !def.note.includes('\n\n\n')) ? [] : [`${def.key}: empty note or paragraph`]),
      // A fill-in like "[name it]" cannot be checked by ear: it belongs in the note, said in one's own words — or the
      // prayer stops for it: a moment for own words, `[… prompt]` (DECISIONS #181, #190).
      ...FORMS.flatMap((form) =>
        builtinSegments(def, form)
          .filter((segment) => /[[\]]/.test(segment) && !isOwnWords(segment))
          .map((segment) => `${def.key}/${form}: ${segment}`),
      ),
    ])
    expect(problems).toEqual([])
    const strongholds = BUILTIN_TEXTS.filter((def) => def.key.includes('.stronghold-'))
    expect(strongholds).toHaveLength(58)
    expect(strongholds.every((def) => def.note && def.needs.includes('strongholds') && def.tags.includes(def.lang === 'en' ? 'Series on strongholds' : 'Cykl o warowniach'))).toBe(true)
  })

  it('ships the Orthodox prayer book in both languages, tagged as such (DECISIONS #138)', () => {
    const book = BUILTIN_TEXTS.filter((def) => def.key.includes('.orthodox-'))
    expect(book).toHaveLength(292)
    const tag = (lang: string) => (lang === 'en' ? 'Orthodox prayer book' : 'Modlitewnik prawosławny')
    expect(book.filter((def) => !def.tags.includes(tag(def.lang))).map((def) => def.key)).toEqual([])
  })

  it('says the Jesus Prayer seventy-seven, a hundred and fifty and three hundred and thirty-three times (DECISIONS #183)', () => {
    for (const lang of ['en', 'pl']) {
      const said = (key: string) => builtinSegments(BUILTIN_TEXTS.find((def) => def.key === `${lang}.${key}`)!, 'n')
      const [sentence] = said('orthodox-jesus-prayer')
      for (const count of [77, 150, 333]) expect(said(`orthodox-jesus-prayer-${count}`)).toEqual(Array(count).fill(sentence))
    }
    // Each fits in one text, so an own copy can be made, and in one session.
    const longest = Math.max(...BUILTIN_TEXTS.map((def) => builtinSegments(def, 'n').length))
    expect(longest).toBeLessThanOrEqual(Math.min(MAX_SEGMENTS_PER_TEXT, MAX_SESSION_SEGMENTS))
  })

  it('tags every prayer-point text and says before it where it stands and what to read (DECISIONS #143)', () => {
    const points = BUILTIN_TEXTS.filter((def) => def.key.includes('.points-'))
    expect(points.length).toBeGreaterThanOrEqual(34)
    const tag = (lang: string) => (lang === 'en' ? 'Prayer points' : 'Punkty modlitewne')
    expect(points.filter((def) => !def.tags.includes(tag(def.lang)) || !def.note).map((def) => def.key)).toEqual([])
    // Nobody says hundreds of points in one go: long pages become several texts.
    expect(points.filter((def) => builtinSegments(def, 'n').length > 60).map((def) => def.key)).toEqual([])
  })

  it('tags the prayers for renouncing divination, notes them, and walks the path in a set of ten (DECISIONS #169)', () => {
    const series = BUILTIN_TEXTS.filter((def) => def.key.includes('.divination-'))
    expect(series).toHaveLength(36)
    const tag = (lang: string) => (lang === 'en' ? 'Renouncing divination' : 'Wyrzeczenie się wróżbiarstwa')
    expect(series.filter((def) => !def.tags.includes(tag(def.lang)) || !def.note).map((def) => def.key)).toEqual([])
    expect(series.filter((def) => def.set?.key === 'divination-renouncing')).toHaveLength(20)
    // Fill-ins and the Catholic additions live in the notes; the prayers name no website, ministry or teacher (#134).
    expect(series.filter((def) => /catholic answers|derek prince|unbound|neil anderson|modlitwa7|szum z nieba/i.test(JSON.stringify(def))).map((def) => def.key)).toEqual([])
  })

  it('gives God sixty emotions in eleven parts, and all of them in the full prayer (DECISIONS #185)', () => {
    for (const lang of ['en', 'pl']) {
      const parts = BUILTIN_TEXTS.filter((def) => def.lang === lang && def.set?.key === 'heart-wounds')
      expect(parts).toHaveLength(11)
      const said = (def: (typeof parts)[number]) => builtinSegments(def, 'n').slice(1, -1)
      const all = said(BUILTIN_TEXTS.find((def) => def.key === `${lang}.heart-wounds-all`)!)
      expect(all).toEqual(parts.flatMap(said))
      expect(new Set(all).size).toBe(120)
      // Given to God first, healing taken in exchange right after.
      const [give, take] = lang === 'en' ? ['I give You all my ', 'in exchange I take healing and '] : ['oddaję Ci ', 'w zamian biorę uzdrowienie i ']
      expect(all.filter((sentence, i) => !sentence.includes(i % 2 === 0 ? give : take))).toEqual([])
    }
  })

  it('numbers the parts of every set 1 to n under one name, the same in both languages (DECISIONS #144)', () => {
    const problems: string[] = []
    const sets = new Map<string, LibraryTextDef['set'][]>()
    for (const def of BUILTIN_TEXTS) {
      if (!def.set) continue
      const key = `${def.lang}:${def.set.key}`
      sets.set(key, [...(sets.get(key) ?? []), def.set])
      const pair = BUILTIN_TEXTS.find((other) => other.key === def.key.replace(/^(en|pl)\./, def.lang === 'en' ? 'pl.' : 'en.'))
      if (pair?.set?.key !== def.set.key || pair.set.part !== def.set.part) problems.push(`${def.key}: its pair is another part`)
    }
    for (const [key, parts] of sets) {
      const numbers = parts.map((set) => set?.part).sort((a, b) => (a ?? 0) - (b ?? 0))
      if (numbers.join() !== parts.map((_, i) => i + 1).join()) problems.push(`${key}: parts ${numbers.join()}`)
      if (parts.length < 2 || parts.some((set) => set?.parts !== parts.length || set.title !== parts[0]?.title)) problems.push(`${key}: count or name`)
    }
    expect(problems).toEqual([])
    expect(sets.size).toBe(50)
  })

  it('holds no duplicates: one title per language, and no two texts sharing half their sentences (DECISIONS #130)', () => {
    const fold = (sentence: string) => sentence.toLowerCase().replace(/[^\p{L} ]/gu, '').replace(/\s+/g, ' ').trim()
    const problems: string[] = []
    for (const lang of ['en', 'pl'] as const) {
      const texts = BUILTIN_TEXTS.filter((def) => def.lang === lang)
      const titles = texts.map((def) => def.title.toLowerCase())
      problems.push(...titles.filter((title, index) => titles.indexOf(title) !== index).map((title) => `${lang}: title ${title}`))
      const sentences = texts.map((def) => new Set(builtinSegments(def, 'n').map(fold)))
      for (const [i, a] of sentences.entries()) {
        for (let j = i + 1; j < sentences.length; j++) {
          const b = sentences[j] as Set<string>
          const shared = [...a].filter((sentence) => b.has(sentence)).length
          if (shared / Math.min(a.size, b.size) < 0.5) continue
          // On purpose: the Jesus Prayer comes once and in counts (#183), the wounds of the heart in parts and in full (#185).
          const keys = [texts[i]?.key ?? '', texts[j]?.key ?? '']
          if (keys.every((key) => key.includes('.orthodox-jesus-prayer'))) continue
          if (keys.every((key) => key.includes('.heart-wounds-')) && keys.some((key) => key.endsWith('-all'))) continue
          problems.push(`${texts[i]?.key} ~ ${texts[j]?.key}`)
        }
      }
    }
    expect(problems).toEqual([])
  })

  it('stops the prayer to the guardian angel for the request, at the same sentence in both languages (DECISIONS #190)', () => {
    const moments = (lang: string) =>
      builtinSegments(BUILTIN_TEXTS.find((def) => def.key === `${lang}.guardian-angel-request`)!, 'n').map(isOwnWords)
    expect(moments('en').filter(Boolean)).toHaveLength(1)
    expect(moments('pl')).toEqual(moments('en'))
    // The prayer against every curse names its verses in the note, as every library prayer does.
    for (const lang of ['en', 'pl']) expect(BUILTIN_TEXTS.find((def) => def.key === `${lang}.breaking-every-curse`)?.note).toBeTruthy()
  })

  it('expands inline m/f/n sentences of the library into variants', () => {
    const base = { key: 'pl.x', lang: 'pl', type: 'prayer', title: 'X', splitMode: 'sentence', tags: [], needs: [] } satisfies Omit<
      LibraryTextDef,
      'segments'
    >
    const plain = expandLibraryText({ ...base, segments: ['Jeden.', 'Dwa.'] })
    expect(plain).toMatchObject({ segments: ['Jeden.', 'Dwa.'] })
    expect(plain.variants).toBeUndefined()
    const gendered = expandLibraryText({
      ...base,
      segments: ['Jeden.', { m: 'Jestem wolny.', f: 'Jestem wolna.', n: 'Mam wolność.' }],
    })
    expect(gendered.segments).toBeUndefined()
    expect(gendered.variants).toEqual({
      m: ['Jeden.', 'Jestem wolny.'],
      f: ['Jeden.', 'Jestem wolna.'],
      n: ['Jeden.', 'Mam wolność.'],
    })
  })

  it('sessions use the bundled core texts of the same language', () => {
    const texts = new Map(CORE_TEXTS.map((t) => [t.key, t]))
    const problems = BUILTIN_SESSIONS.flatMap((session) =>
      session.items.flatMap((item) =>
        texts.get(item.text)?.lang === session.lang && item.repeat >= 1 ? [] : [`${session.key} → ${item.text}`],
      ),
    )
    expect(problems).toEqual([])
  })

  it('expands the morning sessions to 10 segments', () => {
    const texts = new Map(BUILTIN_TEXTS.map((t) => [t.key, t]))
    const size = (key: string) => {
      const session = BUILTIN_SESSIONS.find((s) => s.key === key)!
      return session.items.reduce((sum, item) => sum + builtinSegments(texts.get(item.text)!, 'n').length * item.repeat, 0)
    }
    expect(size('pl.poranne-afirmacje')).toBe(10)
    expect(size('en.morning-affirmations')).toBe(10)
  })

  it('holds no Hail Mary and no rosary decade (DECISIONS #135)', () => {
    const keys = [...BUILTIN_TEXTS.map((t) => t.key), ...BUILTIN_SESSIONS.map((s) => s.key)]
    expect(keys.filter((key) => [...RETIRED_BUILTIN_TEXTS, ...RETIRED_BUILTIN_SESSIONS].includes(key as never))).toEqual([])
    const sentences = BUILTIN_TEXTS.flatMap((t) => builtinSegments(t, 'n'))
    expect(sentences.filter((sentence) => /hail mary|zdrowaś maryjo|święta maryjo/i.test(sentence))).toEqual([])
  })
})
