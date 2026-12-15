import { describe, expect, it } from 'vitest'
import { browserLang, countryOf, detectLanguage } from './detect'

describe('detectLanguage (DECISIONS #168)', () => {
  it('speaks Polish in Poland, even to a phone set to English', () => {
    expect(detectLanguage({ languages: ['en-US', 'en'], timeZone: 'Europe/Warsaw' })).toEqual({ lang: 'pl', reason: 'country', country: 'PL', browser: 'en' })
    expect(detectLanguage({ languages: ['pl-PL'], timeZone: 'Europe/Warsaw' }).lang).toBe('pl')
  })

  it('knows Poland from a preferred locale too, when the time zone says nothing', () => {
    expect(detectLanguage({ languages: ['en-PL'], timeZone: 'UTC' })).toMatchObject({ lang: 'pl', reason: 'country', country: 'PL' })
    expect(detectLanguage({ languages: ['en_PL'] })).toMatchObject({ lang: 'pl', country: 'PL' })
  })

  it('keeps Polish for Poles abroad and English for everyone else', () => {
    expect(detectLanguage({ languages: ['pl'], timeZone: 'Europe/London' })).toEqual({ lang: 'pl', reason: 'browser', browser: 'pl' })
    expect(detectLanguage({ languages: ['en-GB'], timeZone: 'Europe/London' })).toEqual({ lang: 'en', reason: 'browser', browser: 'en' })
    expect(detectLanguage({ languages: ['de-DE', 'en-US', 'pl'], timeZone: 'Europe/Berlin' })).toMatchObject({ lang: 'en', reason: 'browser' })
  })

  it('falls back to English when nothing tells', () => {
    expect(detectLanguage({ languages: ['de-DE', 'fr'], timeZone: 'Europe/Berlin' })).toEqual({ lang: 'en', reason: 'default' })
    expect(detectLanguage({ languages: [] })).toEqual({ lang: 'en', reason: 'default' })
  })
})

describe('the hints', () => {
  it('reads the first language the app speaks', () => {
    expect(browserLang(['uk-UA', 'PL', 'en'])).toBe('pl')
    expect(browserLang(['english'])).toBeUndefined()
  })

  it('reads a country only where it decides the language', () => {
    expect(countryOf({ languages: ['en-US'], timeZone: 'America/New_York' })).toBeUndefined()
    expect(countryOf({ languages: ['zh-Hant-PL'] })).toBe('PL')
  })
})
