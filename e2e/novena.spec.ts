import { expect, test } from '@playwright/test'
import { finishOnboarding, installFakeSpeech, storedApp } from './fakeSpeech.ts'

const starts = (page: import('@playwright/test').Page) =>
  page.evaluate(() => (window as unknown as { __fakeSpeech: { started: number } }).__fakeSpeech.started)

test('a day of a novena is prayed with time for one’s own words, counted, and waits on Today', async ({ page }) => {
  test.setTimeout(150_000)
  await page.clock.install()
  await installFakeSpeech(page, { live: true, wordDelayMs: 5 })
  await finishOnboarding(page)

  await page.goto('./#/library')
  await page.getByRole('link', { name: /^(Nowenny|Novenas)$/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^(Nowenny|Novenas)$/)
  await page.getByRole('searchbox').fill(/^pl/.test(await page.evaluate(() => document.documentElement.lang)) ? 'Roch' : 'Rocco')
  await page.locator('a[href$="/novenas/st-rocco"]').first().click()
  await page.getByRole('button', { name: /Rozpocznij nowennę|Begin the novena/ }).click()

  await expect(page.getByTestId('segment-text')).toBeVisible()
  await page.getByRole('button', { name: /^(Mów|Speak)$/ }).click()
  await page.getByRole('button', { name: /Rozumiem – dalej|I understand — continue/ }).click()

  // The place for own words: the clock runs, the button waits for 30 seconds and the microphone is off.
  const moment = page.getByTestId('own-words')
  await expect(moment).toBeVisible({ timeout: 60_000 })
  await expect(page.getByTestId('segment-text')).toHaveCount(0)
  const done = page.getByRole('button', { name: /^(Skończone, dalej|I have finished)$/ })
  await expect(done).toBeDisabled()
  const before = await starts(page)
  await page.clock.fastForward(20_000)
  await expect(page.getByTestId('own-words-time')).toHaveText(/^0:2\d$/)
  await expect(done).toBeDisabled()
  await page.clock.fastForward(10_000)
  await expect(done).toBeEnabled()
  expect(await starts(page)).toBe(before)
  await done.click()

  // The microphone comes back by itself for the rest of the prayer.
  await page.waitForURL(/summary$/, { timeout: 90_000 })
  expect(await starts(page)).toBeGreaterThan(before)
  await expect(page.getByText(/Dzień 1 z 9|Day 1 of 9/)).toBeVisible()
  await page.getByRole('link', { name: /Do nowenny|To the novena/ }).click()
  await expect(page.getByText(/Dzisiejszy dzień odmówiony|Today’s day is prayed/)).toBeVisible()
  await page.goto('./#/')
  await expect(page.getByRole('region', { name: /Twoja nowenna|Your novena/ })).toContainText(/Dzień 1 z 9 odmówiony|Day 1 of 9 prayed/)
})

test('own words go on by themselves at the longest time, and the limits are settings', async ({ page }) => {
  test.setTimeout(120_000)
  await page.clock.install()
  await installFakeSpeech(page, { live: true, wordDelayMs: 5 })
  await finishOnboarding(page)
  await page.goto('./#/settings')
  await page.getByRole('group', { name: /^(Najwyżej|At most)$/ }).getByText('2:00', { exact: true }).click()
  await expect.poll(() => storedApp(page, 'ownWordsMax')).toBe(120)

  // An own prayer with a moment put in by the editor's button.
  await page.goto('./#/library/new')
  await page.getByLabel(/^(Tytuł|Title)$/).fill('My prayer')
  await page.locator('textarea').first().fill('Father, hear my prayer today.')
  await page.getByRole('button', { name: /Dodaj miejsce na własne słowa|Add a moment for your own words/ }).click()
  await expect(page.locator('textarea').first()).toHaveValue(/today\. \[… .+\]$/)
  await page.getByRole('button', { name: /^(Zapisz|Save)/ }).click()
  await page.getByRole('button', { name: /^(Powiedz teraz|Say it now)/ }).click()
  await page.getByRole('button', { name: /^(Mów|Speak)$/ }).click()
  await page.getByRole('button', { name: /Rozumiem – dalej|I understand — continue/ }).click()
  await expect(page.getByTestId('own-words')).toBeVisible({ timeout: 30_000 })
  await page.clock.fastForward(121_000)
  await page.waitForURL(/summary$/, { timeout: 30_000 })
})

test('a library prayer stops for the request and goes on to its end (DECISIONS #190)', async ({ page }) => {
  test.setTimeout(150_000)
  await page.clock.install()
  await installFakeSpeech(page, { live: true, wordDelayMs: 5 })
  await finishOnboarding(page)

  await page.goto('./#/library')
  const polish = /^pl/.test(await page.evaluate(() => document.documentElement.lang))
  await page.getByRole('searchbox').fill(polish ? 'Anioła Stróża z moją prośbą' : 'Guardian Angel with My Request')
  await page.getByRole('link', { name: /Do mojego Anioła Stróża, z moją prośbą|To My Guardian Angel, with My Request/ }).first().click()
  // The page shows the moment as a prompt, not as brackets.
  await expect(page.getByText(/nazwij to, z czym się zmagasz|name what you struggle with/i).first()).toBeVisible()
  await page.getByRole('button', { name: /^(Powiedz teraz|Say it now)/ }).click()
  await page.getByRole('button', { name: /^(Mów|Speak)$/ }).click()
  await page.getByRole('button', { name: /Rozumiem – dalej|I understand — continue/ }).click()

  const moment = page.getByTestId('own-words')
  await expect(moment).toBeVisible({ timeout: 60_000 })
  await expect(moment).toContainText(/nazwij to, z czym się zmagasz|name what you struggle with/i)
  const before = await starts(page)
  await page.clock.fastForward(30_000)
  await page.getByRole('button', { name: /^(Skończone, dalej|I have finished)$/ }).click()
  await page.waitForURL(/summary$/, { timeout: 90_000 })
  expect(await starts(page)).toBeGreaterThan(before)
})
