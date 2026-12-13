import { expect, test } from '@playwright/test'
import { finishOnboarding, installFakeSpeech } from './fakeSpeech.ts'

test('a course lesson is read, prayed aloud to the end, counted, and leads to the next lesson', async ({ page }) => {
  test.setTimeout(120_000)
  await installFakeSpeech(page, { live: true, wordDelayMs: 5 })
  await finishOnboarding(page)
  await page.getByRole('navigation').getByRole('link', { name: /Biblioteka|Library/ }).click()
  await page.getByRole('link', { name: /^(Kurs|Course)$/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Biblijne Prawdy Boże|Biblical Truths of God/)
  await page.getByRole('link', { name: /Zacznij pierwszą lekcję|Begin the first lesson/ }).click()

  // The reading first, then the prayer task under it.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Nowe narodzenie|The New Birth/)
  await expect(page.getByRole('heading', { name: /Pomódl się na głos|Pray aloud/ })).toBeVisible()
  await page.getByRole('button', { name: /^(Módl się|Pray)$/ }).click()

  await expect(page.getByTestId('segment-text')).toBeVisible()
  await page.getByRole('button', { name: /^(Mów|Speak)$/ }).click()
  await page.getByRole('button', { name: /Rozumiem – dalej|I understand — continue/ }).click()
  await page.waitForURL(/summary$/, { timeout: 90_000 })
  await expect(page.getByText(/Lekcja 1 z 85 ukończona|Lesson 1 of 85 done/)).toBeVisible()
  await expect(page.getByText(/Nowy początek|A New Beginning/).first()).toBeVisible()

  await page.getByRole('link', { name: /Następna lekcja|Next lesson/ }).click()
  await expect(page).toHaveURL(/#\/course\/the-way$/)
  await page.getByRole('link', { name: /^(Wstecz|Back)$/ }).click()
  await expect(page).toHaveURL(/#\/course$/)
  await expect(page.getByRole('progressbar', { name: /1 z 85 lekcji|1 of 85 lessons/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Następna lekcja|Next lesson/ })).toBeVisible()
})
