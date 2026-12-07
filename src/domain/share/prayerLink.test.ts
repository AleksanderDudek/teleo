import { describe, expect, it } from 'vitest'
import {
  decodeOwnPrayer,
  encodeOwnPrayer,
  isBuiltinKey,
  MAX_PRAYER_CODE,
  parseSharedPrayer,
  sharedPrayerHash,
  type OwnPrayer,
} from './prayerLink'

const PRAYER: OwnPrayer = {
  title: 'Moja modlitwa poranna',
  lang: 'pl',
  type: 'prayer',
  splitMode: 'sentence',
  sentences: ['Panie, dziękuję Ci za ten dzień.', 'Prowadź mnie dziś drogą pokoju.', 'Zażółć gęślą jaźń — amen.'],
  needs: ['peace'],
}

const base64url = (text: string) => {
  let binary = ''
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

describe('own prayers in a link (DECISIONS #149)', () => {
  it('travel compressed and come back whole, Polish letters included', async () => {
    const code = await encodeOwnPrayer(PRAYER)
    expect(code).toMatch(/^z[A-Za-z0-9_-]+$/)
    expect(await decodeOwnPrayer(code)).toEqual(PRAYER)
  })

  it('keep a note and leave out what is empty', async () => {
    const withNote = { ...PRAYER, needs: [], note: 'Na każdy poranek.' }
    const decoded = await decodeOwnPrayer(await encodeOwnPrayer(withNote))
    expect(decoded).toEqual({ ...PRAYER, needs: undefined, note: 'Na każdy poranek.' })
    expect(decoded).not.toHaveProperty('needs')
  })

  it('are read uncompressed too (a browser without CompressionStream wrote them)', async () => {
    const code = `j${base64url(JSON.stringify({ v: 1, title: PRAYER.title, lang: 'pl', type: 'prayer', split: 'sentence', sentences: PRAYER.sentences }))}`
    expect(await decodeOwnPrayer(code)).toEqual({ ...PRAYER, needs: undefined })
  })

  it('a long prayer gets a much shorter code than its words', async () => {
    const sentences = Array.from({ length: 60 }, (_, i) => `Panie Jezu, w imię Twoje proszę o łaskę numer ${'jeden '.repeat((i % 5) + 1)}i pokój.`)
    const code = await encodeOwnPrayer({ ...PRAYER, sentences })
    expect(code.length).toBeLessThan(sentences.join(' ').length / 2)
    expect((await decodeOwnPrayer(code))?.sentences).toEqual(sentences)
  })

  it.each([
    ['empty', ''],
    ['not base64url', 'z@@@'],
    ['an unknown first letter', `x${base64url('{}')}`],
    ['broken deflate', 'zAAAA'],
    ['not JSON', `j${base64url('hello')}`],
    ['too long', `j${'A'.repeat(MAX_PRAYER_CODE)}`],
  ])('reject a damaged code: %s', async (_, code) => {
    expect(await decodeOwnPrayer(code)).toBeNull()
  })

  it.each<[string, Record<string, unknown>]>([
    ['a newer version', { v: 2 }],
    ['an empty title', { title: '  ' }],
    ['a title over 120 characters', { title: 'a'.repeat(121) }],
    ['an unknown language', { lang: 'de' }],
    ['an unknown type', { type: 'poem' }],
    ['an unknown split', { split: 'word' }],
    ['no sentences', { sentences: [] }],
    ['an empty sentence', { sentences: ['Amen.', ' — '] }],
    ['a sentence over 80 words', { sentences: ['słowo '.repeat(81)] }],
    ['over 150 sentences', { sentences: Array.from({ length: 151 }, () => 'Amen.') }],
    ['a strange need', { needs: ['<script>'] }],
    ['an extra field', { evil: true }],
  ])('reject a prayer the editor would not take: %s', async (_, change) => {
    const json = { v: 1, title: PRAYER.title, lang: 'pl', type: 'prayer', split: 'sentence', sentences: PRAYER.sentences, ...change }
    expect(await decodeOwnPrayer(`j${base64url(JSON.stringify(json))}`)).toBeNull()
  })
})

describe('the shared-prayer address', () => {
  it('names a library prayer by its key, an own prayer by its code', () => {
    expect(sharedPrayerHash({ kind: 'builtin', key: 'pl.ojcze-nasz' })).toBe('#/p?k=pl.ojcze-nasz')
    expect(sharedPrayerHash({ kind: 'own', code: 'zAbC_-' })).toBe('#/p?t=zAbC_-')
  })

  it('reads the address back, and nothing that is not one', () => {
    expect(parseSharedPrayer(new URLSearchParams('k=pl.ojcze-nasz'))).toEqual({ kind: 'builtin', key: 'pl.ojcze-nasz' })
    expect(parseSharedPrayer(new URLSearchParams('t=zAbC'))).toEqual({ kind: 'own', code: 'zAbC' })
    expect(parseSharedPrayer(new URLSearchParams('k=../../etc'))).toBeNull()
    expect(parseSharedPrayer(new URLSearchParams(''))).toBeNull()
  })

  it('knows a library key', () => {
    expect(isBuiltinKey('en.lords-prayer')).toBe(true)
    expect(isBuiltinKey('de.vater-unser')).toBe(false)
    expect(isBuiltinKey(`pl.${'a'.repeat(100)}`)).toBe(false)
  })
})
