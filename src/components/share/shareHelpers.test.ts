import { describe, expect, it } from 'vitest'
import { appAddress, directLinks, fileSlug, prayerWords } from './shareHelpers'

describe('sharing a prayer (DECISIONS #149)', () => {
  it('builds addresses on this build’s own base', () => {
    expect(appAddress('#/p?k=pl.ojcze-nasz', 'https://example.org')).toBe(`https://example.org${import.meta.env.BASE_URL}#/p?k=pl.ojcze-nasz`)
  })

  it('sends the words as written: sentences joined as the text splits them, then the invitation and the address', () => {
    const words = { title: 'Poranek', sentences: ['Dziękuję.', 'Prowadź mnie.'], footer: 'Pomódl się na głos z Teleo:', url: 'https://x.test/' }
    expect(prayerWords({ ...words, splitMode: 'sentence' })).toBe('Poranek\n\nDziękuję. Prowadź mnie.\n\nPomódl się na głos z Teleo:\nhttps://x.test/')
    expect(prayerWords({ ...words, splitMode: 'line' })).toContain('Dziękuję.\nProwadź mnie.')
  })

  it('offers direct links that carry the text and the address', () => {
    const links = directLinks({ text: 'Pomódl się ze mną', url: 'https://x.test/#/p?k=pl.a', subject: 'Poranek' })
    expect(links.map((link) => link.id)).toEqual(['whatsapp', 'telegram', 'facebook', 'x', 'email'])
    for (const link of links) expect(decodeURIComponent(link.url)).toContain('https://x.test/#/p?k=pl.a')
  })

  it('names files after the title in plain letters', () => {
    expect(fileSlug('Ojcze nasz')).toBe('ojcze-nasz')
    expect(fileSlug('Modlitwa o łaskę — część 2/21')).toBe('modlitwa-o-laske-czesc-2-21')
    expect(fileSlug('!!!')).toBe('teleo')
  })
})
