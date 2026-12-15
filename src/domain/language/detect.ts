import type { Lang } from '@/domain/types'

/**
 * Where the device says it is, without asking anyone (DECISIONS #168): a time zone that belongs to one country.
 * Only countries whose language the app speaks — and is not the fallback — matter; Poland has one zone.
 */
const COUNTRY_BY_ZONE: Readonly<Record<string, string>> = { 'Europe/Warsaw': 'PL' }

/** The app's language in a country, where it differs from the fallback. */
const LANG_BY_COUNTRY: Readonly<Record<string, Lang>> = { PL: 'pl' }

const FALLBACK: Lang = 'en'

export interface LanguageHints {
  /** `navigator.languages`, most preferred first. */
  languages: readonly string[]
  /** `Intl.DateTimeFormat().resolvedOptions().timeZone`. */
  timeZone?: string
}

export interface DetectedLanguage {
  lang: Lang
  /** What decided: the country, the browser's language, or nothing (the fallback). */
  reason: 'country' | 'browser' | 'default'
  /** ISO 3166 code, when the device gives one away. */
  country?: string
  /** The browser's first language the app speaks, when it has one. */
  browser?: Lang
}

/** `pl-PL` → `pl`; `en_GB` → `en`; anything else → undefined. */
function languageOf(tag: string): Lang | undefined {
  const language = tag.trim().toLowerCase().split(/[-_]/)[0]
  return language === 'pl' || language === 'en' ? language : undefined
}

/** `en-PL` → `PL`, `zh-Hant-TW` → `TW`; no region → undefined. */
function regionOf(tag: string): string | undefined {
  const region = tag
    .trim()
    .split(/[-_]/)
    .slice(1)
    .find((part) => /^[a-z]{2}$/i.test(part))
  return region?.toUpperCase()
}

/** The browser's first preferred language that the app speaks. */
export function browserLang(languages: readonly string[]): Lang | undefined {
  for (const tag of languages) {
    const lang = languageOf(tag)
    if (lang) return lang
  }
  return undefined
}

/**
 * The country the device is in: its time zone first (where it is set to live), else the region of a preferred locale
 * (`en-PL`: English, formats of Poland). Undefined when neither tells.
 */
export function countryOf({ languages, timeZone }: LanguageHints): string | undefined {
  const fromZone = timeZone ? COUNTRY_BY_ZONE[timeZone] : undefined
  if (fromZone) return fromZone
  for (const tag of languages) {
    const region = regionOf(tag)
    if (region && LANG_BY_COUNTRY[region]) return region
  }
  return undefined
}

/**
 * The first start's language (DECISIONS #168). In Poland: Polish, whatever language the phone is set to — many
 * Polish phones run in English. Elsewhere: the browser's language when the app speaks it (Polish abroad stays
 * Polish), else English. Nothing leaves the device: no IP lookup, no request.
 */
export function detectLanguage(hints: LanguageHints): DetectedLanguage {
  const country = countryOf(hints)
  const browser = browserLang(hints.languages)
  const extra = { ...(country ? { country } : {}), ...(browser ? { browser } : {}) }
  const byCountry = country ? LANG_BY_COUNTRY[country] : undefined
  if (byCountry) return { lang: byCountry, reason: 'country', ...extra }
  if (browser) return { lang: browser, reason: 'browser', ...extra }
  return { lang: FALLBACK, reason: 'default', ...extra }
}

/** The hints of this device; safe where `navigator` or `Intl` are missing. */
export function deviceHints(): LanguageHints {
  const nav = globalThis.navigator
  const languages = nav?.languages?.length ? nav.languages : nav?.language ? [nav.language] : []
  let timeZone: string | undefined
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {
    timeZone = undefined
  }
  return timeZone ? { languages, timeZone } : { languages }
}
