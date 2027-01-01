import { expect, test } from '@playwright/test'
import { finishOnboarding, installFakeSpeech } from './fakeSpeech.ts'

const starts = (page: import('@playwright/test').Page) =>
  page.evaluate(() => (window as unknown as { __fakeSpeech: { started: number } }).__fakeSpeech.started)

test('an experiment: a prayer, the closing moment for the request, a note, and the day counted', async ({ page }) => {
  test.setTimeout(150_000)
  await page.clock.install()
  await installFakeSpeech(page, { live: true, wordDelayMs: 5 })
  await finishOnboarding(page)

  // An own prayer without a moment of its own.
  await page.goto('./#/library/new')
  await page.getByLabel(/^(Tytuł|Title)$/).fill('My psalm')
  await page.locator('textarea').first().fill('Have mercy on me, O God.')
  await page.getByRole('button', { name: /^(Zapisz|Save)/ }).click()

  // From the prayer's page to the form; seven days and an intention.
  await page.getByRole('link', { name: /Zacznij eksperyment z tą modlitwą|Begin an experiment with this prayer/ }).click()
  await expect(page.getByText(/czas na własne słowa, najwyżej 10:00|time for your own words, up to 10:00/)).toBeVisible()
  await page.getByRole('button', { name: /^7 (dni|days)$/ }).click()
  await page.getByLabel(/O co prosisz Boga|What do you ask God for/).fill('peace at home')
  await page.getByRole('button', { name: /^(Zacznij|Begin)$/ }).click()

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('My psalm')
  await expect(page.getByTestId('experiment-grid').locator('[data-mark="today"]')).toHaveCount(1)
  await page.getByRole('button', { name: /Módl się dziś|Pray today/ }).click()

  await expect(page.getByTestId('segment-text')).toBeVisible()
  await page.getByRole('button', { name: /^(Mów|Speak)$/ }).click()
  await page.getByRole('button', { name: /Rozumiem – dalej|I understand — continue/ }).click()

  // The closing moment: the intention on screen, the microphone off, and its own button.
  const moment = page.getByTestId('own-words')
  await expect(moment).toBeVisible({ timeout: 60_000 })
  await expect(moment).toContainText(/peace at home/i)
  const amen = page.getByRole('button', { name: /^(Wykonało się\. Teleo\. AMEN|It is done\. Teleo\. AMEN)$/ })
  await expect(amen).toBeDisabled()
  const before = await starts(page)
  await page.clock.fastForward(30_000)
  await expect(amen).toBeEnabled()
  expect(await starts(page)).toBe(before)
  await amen.click()

  // The summary asks for today's note.
  await page.waitForURL(/summary$/, { timeout: 90_000 })
  await expect(page.getByText(/Eksperyment: dzień 1 z 7|Experiment: day 1 of 7/)).toBeVisible()
  await page.getByTestId('experiment-note-1').fill('A calmer evening.')
  await page.clock.fastForward(1_000)
  await page.getByRole('link', { name: /Do eksperymentu|To the experiment/ }).click()

  // The day is counted and the note is in the journal, also after a reload.
  await expect(page.getByText(/Dzisiejszy dzień odmówiony|Today is prayed/)).toBeVisible()
  await expect(page.getByTestId('experiment-grid').locator('[data-mark="prayed"]')).toHaveCount(1)
  await page.reload()
  await expect(page.getByTestId('experiment-note-1')).toHaveValue('A calmer evening.')

  // And it waits on Today.
  await page.goto('./#/')
  await expect(page.getByRole('region', { name: /Twoje eksperymenty|Your experiments/ })).toContainText(/Dzień 1 z 7 odmówiony|Day 1 of 7 prayed/)
})
