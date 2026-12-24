import { expect, test, type Page } from '@playwright/test'
import { finishOnboarding, installFakeSpeech, libraryReady } from './fakeSpeech.ts'

// Without the service worker, so a static page of the site can be opened with the app (and its database) closed.
test.use({ locale: 'pl-PL', actionTimeout: 20_000, acceptDownloads: true, serviceWorkers: 'block' })

/** Says "Chwała Ojcu" once, so there is something to keep. */
async function practise(page: Page) {
  await installFakeSpeech(page, { live: true, wordDelayMs: 10 })
  await finishOnboarding(page)
  await page.goto('./#/library/builtin%3Apl.chwala-ojcu')
  await page.getByRole('button', { name: 'Powiedz teraz' }).click()
  await page.getByRole('button', { name: 'Mów' }).click()
  await page.getByRole('button', { name: 'Rozumiem – dalej' }).click()
  await page.waitForURL(/summary$/)
}

/** The browser loses Teleo's database, the way an eviction or "clear site data" would; the folder is not the browser's. */
const loseDatabases = (page: Page, names: string[]) =>
  page.evaluate(async (all) => {
    for (const name of all) {
      await new Promise<void>((resolve, reject) => {
        const request = indexedDB.deleteDatabase(name)
        request.onsuccess = () => resolve()
        request.onerror = () => reject(request.error)
      })
    }
  }, names)

/** The Teleo folder's files, read outside the app. */
const filesInFolder = (page: Page) =>
  page.evaluate(async () => {
    const root = await navigator.storage.getDirectory()
    const teleo = await (await root.getDirectoryHandle('Kopie')).getDirectoryHandle('Teleo')
    const names: string[] = []
    for await (const name of (teleo as unknown as { keys(): AsyncIterable<string> }).keys()) names.push(name)
    return names.toSorted()
  })

/** A profile on disk: Chromium's headless build crashes when a private one stores a directory handle in IndexedDB. */
const folderTest = test.extend({
  context: async ({ browserName, playwright, baseURL, locale, timezoneId, viewport, userAgent, isMobile, hasTouch, deviceScaleFactor }, provide, testInfo) => {
    const options = { baseURL, locale, timezoneId, viewport, userAgent, deviceScaleFactor, serviceWorkers: 'block' as const }
    const context = await playwright[browserName].launchPersistentContext(
      testInfo.outputPath('profile'),
      browserName === 'chromium' ? { ...options, isMobile, hasTouch } : options,
    )
    context.setDefaultTimeout(20_000)
    await provide(context)
    await context.close()
  },
})
// Before the fixtures: other engines need no profile for a test they skip.
folderTest.describe(() => {
  folderTest.skip(({ browserName }) => browserName !== 'chromium', 'only Chrome and Edge let a site write to a folder')

  folderTest('copies save themselves to a folder, and bring everything back after the browser lost its data', async ({ page }) => {
    folderTest.setTimeout(150_000)
    // The browser's folder window cannot be driven; a real directory handle stands in for the user's choice.
    await page.addInitScript(() => {
      Object.assign(window, { showDirectoryPicker: async () => (await navigator.storage.getDirectory()).getDirectoryHandle('Kopie', { create: true }) })
    })
    await practise(page)
    // The protection ribbon is the way in (DECISIONS #177): one folder, chosen once, and the ribbon goes.
    await page.goto('./#/')
    const ribbon = page.getByRole('button', { name: 'Zabezpiecz swoje wyniki!' })
    await ribbon.click()
    const protect = page.getByRole('dialog', { name: 'Zabezpiecz swoje wyniki' })
    await protect.getByRole('button', { name: 'Wybierz folder' }).click()
    await expect(protect.getByText('Kopie trafią do: Kopie/Teleo')).toBeVisible()
    await protect.getByRole('button', { name: 'Włącz automatyczne kopie' }).click()
    await expect(ribbon).toHaveCount(0, { timeout: 20_000 })
    await page.goto('./#/settings/data')
    const auto = page.getByRole('region', { name: 'Automatyczne kopie' })
    await expect(auto.getByText(/Kopie zapisują się w: Kopie\/Teleo\. Zapisano/)).toBeVisible({ timeout: 20_000 })
    const [first] = await filesInFolder(page)
    expect(first).toMatch(/^teleo-backup-\d{4}-\d\d-\d\d\.json$/)


    await page.goto('./privacy.html')
    await loseDatabases(page, ['teleo', 'teleo-copies'])
    await page.goto('./')
    await expect(page).toHaveURL(/#\/onboarding$/)
    await page.getByRole('link', { name: 'Mam kopię – przywróć dane' }).click()
    await page.getByRole('button', { name: 'Otwórz folder z kopiami' }).click()
    await page.getByRole('list', { name: 'Kopie w folderze' }).getByRole('button', { name: /^Przywróć kopię z/ }).click()
    await page.getByRole('dialog', { name: 'Przywrócić tę kopię?' }).getByRole('button', { name: 'Zastąp i przywróć' }).click({ timeout: 20_000 })
    await expect(page.getByText('1 dzień z rzędu')).toBeVisible({ timeout: 20_000 })

    // The copies go on by themselves, into a file of their own: the good one stays as it was.
    await page.goto('./#/settings/data')
    await expect(auto.getByText(/Kopie zapisują się w: Kopie\/Teleo/)).toBeVisible()
    expect(await filesInFolder(page)).toEqual([first!.replace('.json', '-2.json'), first].toSorted())
  })
})

test('a copy in the browser makes itself and survives a lost main database', async ({ page }) => {
  test.setTimeout(150_000)
  await practise(page)
  await libraryReady(page)
  await page.goto('./#/settings/data')
  const list = page.getByRole('list', { name: 'Kopie w tej przeglądarce' })
  await expect(list.getByRole('listitem')).toHaveCount(1, { timeout: 30_000 })

  await page.goto('./privacy.html')
  await loseDatabases(page, ['teleo'])
  await page.goto('./')
  await page.getByRole('link', { name: 'Mam kopię – przywróć dane' }).click()
  await list.getByRole('button', { name: /^Przywróć kopię z/ }).click()
  await page.getByRole('dialog', { name: 'Przywrócić tę kopię?' }).getByRole('button', { name: 'Zastąp i przywróć' }).click({ timeout: 20_000 })
  await expect(page.getByText('1 dzień z rzędu')).toBeVisible({ timeout: 20_000 })
})

test('a browser that cannot write to a folder saves to the downloads; an iPhone says what to do', async ({ page, browserName }) => {
  test.setTimeout(120_000)
  if (browserName === 'chromium') await page.addInitScript(() => Object.assign(window, { showDirectoryPicker: undefined }))
  await practise(page)
  await page.goto('./#/settings/data')
  const auto = page.getByRole('region', { name: 'Automatyczne kopie' })
  if (await page.evaluate(() => /iPhone/.test(navigator.userAgent))) {
    await expect(auto.getByText(/nie pozwala stronom samodzielnie zapisywać plików/)).toBeVisible()
    await expect(auto.getByRole('button', { name: 'Włącz automatyczne kopie' })).toHaveCount(0)
    return
  }
  const [download] = await Promise.all([page.waitForEvent('download'), auto.getByRole('button', { name: 'Włącz automatyczne kopie' }).click()])
  expect(download.suggestedFilename()).toMatch(/^teleo-backup-.*\.json\.gz$/)
  await expect(auto.getByText(/Kopie zapisują się w folderze Pobrane\. Zapisano/)).toBeVisible()
  // The packed file opens like any backup.
  await page.locator('input[type="file"]').setInputFiles(await download.path())
  await expect(page.getByRole('dialog', { name: 'Przywrócić tę kopię?' }).getByRole('row', { name: /Aktywne dni/ })).toContainText('1')
})
