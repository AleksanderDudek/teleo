import { expect, test, type Page } from '@playwright/test'
import { finishOnboarding, installFakeSpeech } from './fakeSpeech.ts'

// The protection ribbon (DECISIONS #177). Without the service worker, like the other backup specs.
test.use({ locale: 'pl-PL', actionTimeout: 20_000, acceptDownloads: true, serviceWorkers: 'block' })

const ribbon = (page: Page) => page.getByRole('button', { name: 'Zabezpiecz swoje wyniki!' })

/** Says "Chwała Ojcu" once, so there is something to protect. */
async function practise(page: Page) {
  await page.goto('./#/library/builtin%3Apl.chwala-ojcu')
  await page.getByRole('button', { name: 'Powiedz teraz' }).click()
  await page.getByRole('button', { name: 'Mów' }).click()
  await page.getByRole('button', { name: 'Rozumiem – dalej' }).click()
  await page.waitForURL(/summary$/)
}

test('the ribbon waits for something to protect, then leads to the copies that make themselves', async ({ page, browserName }) => {
  test.setTimeout(120_000)
  // A browser without the folder window saves to the downloads: the one automatic way every engine here can show.
  if (browserName === 'chromium') await page.addInitScript(() => Object.assign(window, { showDirectoryPicker: undefined }))
  await installFakeSpeech(page, { live: true, wordDelayMs: 10 })
  await finishOnboarding(page)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(ribbon(page)).toHaveCount(0)

  await practise(page)
  await page.goto('./#/')
  await expect(ribbon(page)).toBeVisible()
  // Under the share ribbon, in the page: it scrolls away instead of taking a third band of the screen.
  const [share, band] = await Promise.all([
    page.locator('.share-strip').evaluate((element) => element.getBoundingClientRect().bottom),
    page.locator('.backup-strip').evaluate((element) => element.getBoundingClientRect().top),
  ])
  expect(band).toBeGreaterThanOrEqual(share - 1)
  expect(await page.locator('.backup-strip').evaluate((element) => getComputedStyle(element).position)).not.toBe('sticky')

  await ribbon(page).click()
  const dialog = page.getByRole('dialog', { name: 'Zabezpiecz swoje wyniki' })
  await expect(dialog.getByText(/są tylko w tej przeglądarce/)).toBeVisible()

  if (await page.evaluate(() => /iPhone/.test(navigator.userAgent))) {
    // Nothing saves by itself there: the file in one tap, and the Home Screen that lifts Safari's 7-day rule.
    await expect(dialog.getByRole('button', { name: 'Zapisz w Plikach' })).toBeEnabled({ timeout: 20_000 })
    await expect(dialog.getByText(/Zainstaluj Teleo na ekranie początkowym/)).toBeVisible()
    return
  }

  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Włącz automatyczne kopie' }).click()])
  expect(download.suggestedFilename()).toMatch(/^teleo-backup-.*\.json\.gz$/)
  await expect(page.getByText('Automatyczne kopie są włączone')).toBeVisible()
  await expect(dialog).toBeHidden()
  // Gone at once after the user's own success, and on every screen after it.
  await expect(ribbon(page)).toHaveCount(0)
  await page.getByRole('navigation').getByRole('link', { name: 'Postępy' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(ribbon(page)).toHaveCount(0)

  // Your data says the same, from the same rule.
  await page.goto('./#/settings/data')
  await expect(page.getByRole('region', { name: 'Ochrona danych' }).getByText('Kopia trafia co tydzień do folderu Pobrane.')).toBeVisible()
})

test('a fresh file on its own also quiets the ribbon for a week', async ({ page, browserName }) => {
  test.setTimeout(120_000)
  test.skip(browserName === 'webkit', 'the share sheet is the way there; covered above')
  await installFakeSpeech(page, { live: true, wordDelayMs: 10 })
  await finishOnboarding(page)
  await practise(page)
  await page.goto('./#/settings/data')
  const file = page.getByRole('region', { name: 'Kopia w pliku' })
  await file.getByRole('button', { name: 'Utwórz kopię' }).click()
  await Promise.all([page.waitForEvent('download'), file.getByRole('button', { name: 'Pobierz plik' }).click()])
  await expect(page.getByRole('region', { name: 'Ochrona danych' }).getByText(/^Kopia poza przeglądarką z /)).toBeVisible()
  await page.goto('./#/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(ribbon(page)).toHaveCount(0)
})
