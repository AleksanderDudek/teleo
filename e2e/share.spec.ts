import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { finishOnboarding, installFakeSpeech, libraryReady } from './fakeSpeech.ts'

/** The library prayer of each project's language: Our Father, and Glory Be (two sentences: a short film). */
const prayers = (page: Page) =>
  page.evaluate(() => document.documentElement.lang).then((lang) =>
    lang === 'pl'
      ? { father: 'pl.ojcze-nasz', fatherTitle: 'Ojcze nasz', glory: 'pl.chwala-ojcu' }
      : { father: 'en.lords-prayer', fatherTitle: 'The Lord’s Prayer', glory: 'en.glory-be' },
  )

/** Width and height of a PNG, from its header. */
async function pngSize(path: string): Promise<{ width: number; height: number }> {
  const bytes = await readFile(path)
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
}

/** The shared link inside the WhatsApp address of the share sheet (the same one the system sheet sends). */
async function sharedLink(page: Page): Promise<string> {
  const href = await page.getByRole('dialog').getByRole('link', { name: 'WhatsApp' }).getAttribute('href')
  const text = decodeURIComponent(new URL(href ?? '').searchParams.get('text') ?? '')
  const link = text.split('\n').at(-1) ?? ''
  expect(link).toMatch(/#\/p\?(k|t)=/)
  return link
}

const openShare = async (page: Page) => {
  await page.getByRole('button', { name: /^(Udostępnij|Share)$/ }).click()
  await expect(page.getByRole('dialog', { name: /Udostępnij tę modlitwę|Share this prayer/ })).toBeVisible()
}

test('a library prayer is shared by a link that opens it in Teleo', async ({ page }) => {
  await finishOnboarding(page)
  const { father, fatherTitle } = await prayers(page)
  await page.goto(`./#/library/builtin:${father}`)
  await openShare(page)
  const link = await sharedLink(page)
  expect(link).toContain(`#/p?k=${father}`)
  await page.goto(link)
  await expect(page).toHaveURL(new RegExp(`#/library/builtin%3A${father}$`))
  await expect(page.getByRole('heading', { level: 1, name: fatherTitle })).toBeVisible()
})

test('an own prayer travels in its link and is added on the other side, once', async ({ page }) => {
  await finishOnboarding(page)
  const prayer = { v: 1, title: 'Modlitwa od Ani', lang: 'pl', type: 'prayer', split: 'sentence', sentences: ['Panie, prowadź nas dziś.', 'Daj nam pokój.'] }
  await page.goto(`./#/p?t=j${Buffer.from(JSON.stringify(prayer)).toString('base64url')}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Modlitwa od Ani' })).toBeVisible()
  await expect(page.getByText('Daj nam pokój.')).toBeVisible()
  await page.getByRole('button', { name: /Dodaj do moich modlitw|Add to my prayers/ }).click()
  await expect(page).toHaveURL(/#\/library\/[^/]+$/)
  const added = page.url()
  await expect(page.getByRole('heading', { level: 1, name: 'Modlitwa od Ani' })).toBeVisible()

  // Passed on again from here: the browser packs it (deflate), and the same words open the prayer already there.
  await openShare(page)
  const link = await sharedLink(page)
  expect(link).toMatch(/#\/p\?t=z/)
  await page.goto(link)
  await page.getByRole('button', { name: /Dodaj do moich modlitw|Add to my prayers/ }).click()
  await expect(page.getByText(/już jest wśród Twoich|already among yours/)).toBeVisible()
  expect(page.url()).toBe(added)
})

test('a damaged prayer link says so, even before onboarding', async ({ page }) => {
  await page.goto('./#/p?t=zNOT-A-PRAYER')
  await expect(page.getByText(/uszkodzony albo niepełny|damaged or incomplete/)).toBeVisible()
})

test('a first visit from a prayer link shows the prayer and comes back to it after the setup', async ({ page }) => {
  await page.goto('./')
  const { father, fatherTitle } = await prayers(page)
  await page.goto(`./#/p?k=${father}`)
  await expect(page.getByRole('heading', { level: 1, name: fatherTitle })).toBeVisible()
  await page.getByRole('button', { name: /Zacznij z Teleo|Start with Teleo/ }).click()
  await page.getByRole('button', { name: /Zaczynamy|Get started|Pomiń|Skip/ }).first().click()
  await expect(page).toHaveURL(new RegExp(`#/library/builtin%3A${father}$`))
  await expect(page.getByRole('heading', { level: 1, name: fatherTitle })).toBeVisible()
  await libraryReady(page)
})

test('a prayer’s picture is made in the size each network asks for', async ({ page }) => {
  await finishOnboarding(page)
  const { father } = await prayers(page)
  await page.goto(`./#/library/builtin:${father}`)
  await openShare(page)
  for (const [format, size] of [
    ['story', { width: 1080, height: 1920 }],
    ['wide', { width: 1600, height: 900 }],
  ] as const) {
    const row = page.locator(`[data-media="image-${format}"]`)
    const downloading = page.waitForEvent('download')
    await row.getByRole('button', { name: /^(Pobierz|Download)/ }).click()
    const file = await downloading
    expect(file.suggestedFilename()).toMatch(new RegExp(`^teleo-[a-z-]+-${format}\\.png$`))
    const path = test.info().outputPath(file.suggestedFilename())
    await file.saveAs(path)
    expect(await pngSize(path)).toEqual(size)
  }
})

test('a prayer’s film is ready for Reels, TikTok and Stories without asking', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebCodecs H.264 encoding is checked in Chromium')
  await finishOnboarding(page)
  const { glory } = await prayers(page)
  await page.goto(`./#/library/builtin:${glory}`)
  await openShare(page)
  // Made by itself once the sheet opens, after the pictures (DECISIONS #166).
  const row = page.locator('[data-media="video-story"]')
  await expect(row.getByText(/Film gotowy|Film ready/)).toBeVisible({ timeout: 45_000 })
  const downloading = page.waitForEvent('download')
  await row.getByRole('button', { name: /^(Pobierz|Download)/ }).click()
  const file = await downloading
  expect(file.suggestedFilename()).toMatch(/^teleo-[a-z-]+-story\.(mp4|webm)$/)
  const path = test.info().outputPath(file.suggestedFilename())
  await file.saveAs(path)
  expect((await readFile(path)).byteLength).toBeGreaterThan(20_000)

  // Opened again, the sheet has the film at once.
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await openShare(page)
  await expect(page.locator('[data-media="video-story"]').getByText(/Film gotowy|Film ready/)).toBeVisible({ timeout: 2_000 })
})

test('under the support window, Teleo can be sent to friends with a ready description and pictures', async ({ page }) => {
  await finishOnboarding(page)
  const banner = page.getByRole('complementary', { name: /Wyślij Teleo znajomym|Send Teleo to your friends/ })
  await banner.scrollIntoViewIfNeeded()
  await expect(banner.getByRole('button', { name: /Poleć Teleo|Recommend Teleo/ })).toBeVisible()
  await banner.getByRole('button', { name: /Gotowe materiały|Ready materials/ }).click()
  const kit = page.getByRole('dialog', { name: /Materiały do udostępnienia|Materials to share/ })
  await expect(kit.getByTestId('kit-post')).toContainText('aleksanderdudek.github.io/teleo')
  await expect(kit.getByTestId('kit-post')).toContainText('#Teleo')
  const downloading = page.waitForEvent('download')
  await kit.locator('[data-media="image-square"]').getByRole('button', { name: /^(Pobierz|Download)/ }).click()
  const file = await downloading
  expect(file.suggestedFilename()).toBe('teleo-square.png')
  const path = test.info().outputPath(file.suggestedFilename())
  await file.saveAs(path)
  expect(await pngSize(path)).toEqual({ width: 1080, height: 1080 })
})

test('the share ribbon under the support ribbon sends Teleo in one tap and opens the materials (DECISIONS #153)', async ({ page }) => {
  // The system share sheet, recorded.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: ShareData) => {
        ;(window as unknown as { shared?: ShareData }).shared = data
      },
    })
  })
  await finishOnboarding(page)
  const ribbon = page.getByRole('button', { name: /^(Poleć Teleo znajomym|Recommend Teleo to friends)$/ })
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(500)
  await expect(ribbon).toBeInViewport()
  await ribbon.click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { shared?: ShareData }).shared?.url)).toContain('/teleo/')

  await page.getByRole('button', { name: /^(Materiały|Materials)$/ }).click()
  await expect(page.getByRole('dialog', { name: /Materiały do udostępnienia|Materials to share/ })).toBeVisible()

  // Not over a form being filled in.
  await page.goto('./#/library/new')
  await expect(page.getByRole('textbox').first()).toBeVisible()
  await expect(ribbon).toHaveCount(0)
})

test.describe('after a prayer', () => {
  test.use({ locale: 'pl-PL' })

  test('the summary of one prayer offers to pass that prayer on', async ({ page }) => {
    test.setTimeout(120_000)
    await installFakeSpeech(page)
    await finishOnboarding(page)
    await page.goto('./#/library/builtin:pl.chwala-ojcu')
    await page.getByRole('button', { name: 'Powiedz teraz' }).click()
    await page.getByRole('switch', { name: 'Na żywo' }).click()
    const mic = page.getByRole('button', { name: 'Mów' })
    await mic.click()
    await page.getByRole('button', { name: 'Rozumiem – dalej' }).click()
    await expect(page.getByRole('progressbar', { name: 'Zdanie 2 z 2' })).toBeVisible({ timeout: 10_000 })
    await expect(mic).toBeEnabled({ timeout: 10_000 })
    await mic.click()
    await page.waitForURL(/summary$/, { timeout: 30_000 })
    await page.getByRole('button', { name: 'Udostępnij tę modlitwę' }).click()
    await expect(page.getByRole('dialog', { name: 'Udostępnij tę modlitwę' })).toBeVisible()
    expect(await sharedLink(page)).toContain('#/p?k=pl.chwala-ojcu')
  })
})
