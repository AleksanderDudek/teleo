import { expect, test } from '@playwright/test'
import { finishOnboarding, installFakeSpeech } from './fakeSpeech.ts'

test('a Bible reading is said to the end, counts for the challenge and leads to the next one', async ({ page }) => {
  test.setTimeout(120_000)
  await installFakeSpeech(page, { live: true, wordDelayMs: 5 })
  await finishOnboarding(page)
  await page.getByRole('navigation').getByRole('link', { name: /Biblioteka|Library/ }).click()
  await page.getByRole('link', { name: /^(Biblia|The Bible)/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Całe Pismo, na głos|The whole Bible, aloud/)
  await page.getByRole('button', { name: /Czytaj dalej|Read next/ }).click()

  await expect(page.getByTestId('segment-text')).toBeVisible()
  await page.getByRole('button', { name: /^(Mów|Speak)$/ }).click()
  await page.getByRole('button', { name: /Rozumiem – dalej|I understand — continue/ }).click()
  await page.waitForURL(/summary$/, { timeout: 90_000 })
  await expect(page.getByText(/Weź i czytaj|Take Up and Read/)).toBeVisible()
  await expect(page.getByText(/Biblii przeczytane na głos|of the Bible read aloud/).first()).toBeVisible()

  await page.getByRole('button', { name: /Następne czytanie|Next reading/ }).click()
  await expect(page).toHaveURL(/#\/play\/[^/]+$/)
  await expect(page.getByTestId('segment-text')).toBeVisible()
})

test('the page of Psalms shows all hundred and fifty and leads to one that begins inside a reading', async ({ page }) => {
  await installFakeSpeech(page)
  await finishOnboarding(page)
  await page.goto('./#/bible/pbg/PSA')
  const picker = page.getByRole('combobox')
  await expect(picker.locator('option')).toHaveCount(151)
  await expect(page.getByText(/^(Psalmy|Psalms): 150,/)).toBeVisible()
  await picker.selectOption('3') // begins inside 2:11–3:7
  const reading = page.locator('#reading-2')
  await expect(reading).toBeFocused()
  await expect(reading).toBeInViewport()
  await expect(reading).toContainText('2:11–3:7')
  await expect(reading).toContainText('2–3')
  await picker.selectOption('150')
  await expect(page.locator('ol > li button').last()).toBeInViewport()
})

test('the deuterocanonical books have a section of their own, and reading on stays in them', async ({ page }) => {
  test.setTimeout(120_000)
  await installFakeSpeech(page, { live: true, wordDelayMs: 5 })
  await finishOnboarding(page)
  await page.goto('./#/bible')
  const section = page.getByRole('region', { name: /Księgi deuterokanoniczne|Deuterocanonical books/ })
  await expect(section.getByRole('link')).toHaveCount(9)
  await section.getByRole('link', { name: /dodatki greckie|Greek additions/ }).last().click()
  await expect(page.getByRole('combobox').locator('option')).toHaveCount(4) // the prompt, then chapters 3, 13 and 14
  await expect(page.locator('#reading-0')).toContainText('3:24')

  await page.goto('./#/bible/pbg/TOB')
  await page.locator('#reading-0').click()
  await page.getByRole('button', { name: /^(Mów|Speak)$/ }).click()
  await page.getByRole('button', { name: /Rozumiem – dalej|I understand — continue/ }).click()
  await page.waitForURL(/summary$/, { timeout: 90_000 })
  await expect(page.getByText(/Biblii przeczytane na głos|of the Bible read aloud/)).toHaveCount(0)
})
