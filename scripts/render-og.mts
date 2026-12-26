// Renders the link preview `public/og-en.jpg` (the one index.html names) and its Polish twin `public/og.jpg` (1200 × 630, Open Graph and X cards; JPEG, as WhatsApp drops previews of
// more than about 600 KB) with the app's own drawing code:
// a Vite dev server serves scripts/social/render.html, headless Chromium draws it. Run after changing the promo art:
// `npm run og` (the output is committed). DECISIONS #151.
//
// `npm run og -- --preview <folder>` instead writes every picture and a few frames of every film, in both languages,
// to look at the art in all formats at once.
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { chromium, type Page } from '@playwright/test'
import { createServer } from 'vite'

type Size = { width: number; height: number }
interface Social {
  promoImage: (lang: string, format: string | Size, type?: string, points?: string[]) => Promise<string>
  promoFrame: (lang: string, format: string, time: number) => Promise<string>
  prayerImage: (lang: string, format: string, title: string, sentences: string[]) => Promise<string>
  prayerFrame: (lang: string, format: string, title: string, sentences: string[], time: number) => Promise<string>
}
type Call = { [K in keyof Social]: [K, ...Parameters<Social[K]>] }[keyof Social]

const PORT = 5199
const previewAt = process.argv.indexOf('--preview')
const previewDir = previewAt >= 0 ? resolve(process.argv[previewAt + 1] ?? 'social-preview') : null

// The public preview promises only what holds for everyone, so it says nothing about where the voice is processed.
const EN_POINTS = ['Free, no ads, no account', 'Works on your phone, even offline', 'Hundreds of prayers in English and Polish']

const SAMPLE = {
  pl: {
    title: 'Ojcze nasz',
    sentences: [
      'Ojcze nasz, który jesteś w niebie, święć się imię Twoje.',
      'Przyjdź królestwo Twoje, bądź wola Twoja jako w niebie, tak i na ziemi.',
      'Chleba naszego powszedniego daj nam dzisiaj.',
      'I odpuść nam nasze winy, jako i my odpuszczamy naszym winowajcom.',
      'I nie wódź nas na pokuszenie, ale nas zbaw ode złego.',
      'Amen.',
    ],
  },
  en: {
    title: 'The Lord’s Prayer',
    sentences: [
      'Our Father, who art in heaven, hallowed be thy name.',
      'Thy kingdom come, thy will be done, on earth as it is in heaven.',
      'Give us this day our daily bread.',
      'And forgive us our trespasses, as we forgive those who trespass against us.',
      'And lead us not into temptation, but deliver us from evil.',
      'Amen.',
    ],
  },
} as const

async function draw(page: Page, call: Call): Promise<Buffer> {
  const url = await page.evaluate(([name, ...args]) => {
    const social = (window as unknown as { teleoSocial: Record<string, (...a: unknown[]) => Promise<string>> }).teleoSocial
    return social[name]!(...args)
  }, call as unknown as [string, ...unknown[]])
  return Buffer.from(url.split(',')[1] ?? '', 'base64')
}

async function preview(page: Page, dir: string) {
  await mkdir(dir, { recursive: true })
  const out = async (name: string, call: Call) => {
    await writeFile(join(dir, `${name}.png`), await draw(page, call))
    console.log(`wrote ${name}.png`)
  }
  for (const lang of ['pl', 'en'] as const) {
    const { title, sentences } = SAMPLE[lang]
    for (const format of ['story', 'post', 'square', 'wide']) {
      await out(`promo-${lang}-${format}`, ['promoImage', lang, format])
      await out(`prayer-${lang}-${format}`, ['prayerImage', lang, format, title, [...sentences]])
    }
    for (const format of ['story', 'post']) {
      for (const time of [1.5, 6, 11, 15.5]) await out(`promo-${lang}-${format}-${time}s`, ['promoFrame', lang, format, time])
      for (const time of [1, 4, 9, 30]) await out(`prayer-${lang}-${format}-${time}s`, ['prayerFrame', lang, format, title, [...sentences], time])
    }
  }
}

const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 })
  await page.goto(`http://localhost:${PORT}/teleo/scripts/social/render.html`)
  await page.waitForFunction(() => 'teleoSocial' in window)
  if (previewDir) await preview(page, previewDir)
  else {
    for (const [lang, name] of [['en', 'og-en.jpg'], ['pl', 'og.jpg']] as const) {
      const points = lang === 'en' ? EN_POINTS : undefined
      await writeFile(new URL(`../public/${name}`, import.meta.url), await draw(page, ['promoImage', lang, { width: 1200, height: 630 }, 'image/jpeg', points]))
      console.log(`wrote public/${name}`)
    }
  }
} finally {
  await browser.close()
  await server.close()
}
