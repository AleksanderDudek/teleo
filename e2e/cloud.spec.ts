import { expect, test, type Page } from '@playwright/test'
import { finishOnboarding, installFakeSpeech } from './fakeSpeech.ts'

// Without the service worker: on a page it controls, WebKit's requests pass by the fakes below — to the real Google.
test.use({ locale: 'pl-PL', actionTimeout: 20_000, serviceWorkers: 'block' })

const PASSWORD = 'modlitwa-123'

/** Google's sign-in script and Drive's API, in memory; `files` outlives the browser's storage, as the real one does. */
async function fakeGoogle(page: Page) {
  const files = new Map<string, { createdTime: string; content: Buffer }>()
  const requests: string[] = []
  await page.context().route('https://accounts.google.com/gsi/client', (route) => {
    requests.push('script')
    return route.fulfill({
      contentType: 'text/javascript',
      body: `window.google = { accounts: { oauth2: { initTokenClient: (c) => ({ requestAccessToken: () => setTimeout(() => c.callback({ access_token: 't', expires_in: 3600, scope: c.scope }), 20) }) } } }`,
    })
  })
  await page.context().route('https://www.googleapis.com/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*, Authorization', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'Location' }
    const json = (body: unknown) => route.fulfill({ headers, contentType: 'application/json', body: JSON.stringify(body) })
    const id = url.pathname.split('/')[4]
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    requests.push(`${request.method()} ${url.pathname}`)
    if (url.pathname.endsWith('/about')) return json({ user: { emailAddress: 'anna@example.com' } })
    if (request.method() === 'POST') return route.fulfill({ headers: { ...headers, Location: 'https://www.googleapis.com/upload/session' }, body: '' })
    if (request.method() === 'PUT') {
      const content = request.postDataBuffer() ?? Buffer.alloc(0)
      const file = { createdTime: new Date().toISOString(), content }
      files.set(`file${files.size}`, file)
      return json({ id: `file${files.size - 1}`, createdTime: file.createdTime, size: String(content.length) })
    }
    if (request.method() === 'DELETE') {
      files.delete(id!)
      return route.fulfill({ status: 204, headers })
    }
    if (id) return route.fulfill({ headers, contentType: 'application/json', body: files.get(id)!.content })
    return json({ files: [...files].map(([key, f]) => ({ id: key, createdTime: f.createdTime, size: String(f.content.length) })) })
  })
  return { files, requests }
}

test('Drive backup: sealed copies, then a wiped phone gets everything back from the first screen', async ({ page }) => {
  test.setTimeout(150_000)
  const google = await fakeGoogle(page)
  await installFakeSpeech(page, { live: true, wordDelayMs: 10 })
  await finishOnboarding(page)

  await page.goto('./#/library/builtin%3Apl.chwala-ojcu')
  await page.getByRole('button', { name: 'Powiedz teraz' }).click()
  await page.getByRole('button', { name: 'Mów' }).click()
  await page.getByRole('button', { name: 'Rozumiem – dalej' }).click()
  await page.waitForURL(/summary$/)
  await page.goto('./#/settings/data')
  const cloud = page.getByRole('region', { name: 'Kopia na Dysku Google' })
  // Google hears nothing before the user turns to this.
  expect(google.requests).toEqual([])
  await cloud.getByRole('button', { name: 'Włącz kopię na Dysku' }).click()
  await cloud.getByRole('button', { name: 'Zaloguj się do Google' }).click()
  await cloud.getByLabel('Hasło', { exact: true }).filter({ visible: true }).fill(PASSWORD)
  await cloud.getByLabel('Powtórz hasło').fill(PASSWORD)
  await cloud.getByRole('button', { name: 'Włącz i zapisz kopię' }).click()
  await expect(cloud.getByText(/Ostatnia kopia:.*anna@example\.com/)).toBeVisible({ timeout: 20_000 })
  expect(google.files.size).toBe(1)
  const sealed = [...google.files.values()][0]!.content.toString()
  expect(JSON.parse(sealed)).toMatchObject({ app: 'teleo', encrypted: { cipher: 'AES-256-GCM' } })
  expect(sealed).not.toContain('Chwała')

  // The browser drops everything it stored.
  await page.getByRole('button', { name: 'Usuń wszystkie dane' }).click()
  await page.getByRole('dialog').getByRole('textbox').fill('USUŃ')
  await page.getByRole('button', { name: 'Usuń wszystko' }).click()
  await expect(page).toHaveURL(/#\/onboarding$/)

  await page.getByRole('link', { name: 'Mam kopię – przywróć dane' }).click()
  // The way back and the title stand one under the other.
  const back = await page.getByRole('link', { name: 'Wstecz' }).boundingBox()
  const title = await page.getByRole('heading', { level: 1 }).boundingBox()
  expect(back!.y + back!.height).toBeLessThanOrEqual(title!.y + 4)
  await page.getByRole('button', { name: 'Poszukaj na Dysku Google' }).click()
  await page.getByRole('button', { name: 'Zaloguj się do Google' }).click()
  await page.getByRole('button', { name: /^Przywróć kopię z/ }).click()
  const unlock = page.getByRole('dialog', { name: 'Kopia chroniona hasłem' })
  await unlock.getByLabel('Hasło').fill(PASSWORD)
  await unlock.getByRole('button', { name: 'Odblokuj' }).click()
  await page.getByRole('dialog', { name: 'Przywrócić tę kopię?' }).getByRole('button', { name: 'Zastąp i przywróć' }).click({ timeout: 20_000 })
  await expect(page.getByText('1 dzień z rzędu')).toBeVisible({ timeout: 20_000 })

  // The restored phone goes on backing up with the same password.
  await page.goto('./#/settings/data')
  await expect(cloud.getByText(/Ostatnia kopia:.*anna@example\.com/)).toBeVisible()
  expect(google.files.size).toBe(2)
  await cloud.getByRole('button', { name: 'Wyłącz' }).click()
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Wyłącz i usuń kopie' })).toBeEnabled()
  // A fresh page has no sign-in: the same tap signs in and deletes.
  await page.getByRole('dialog').getByRole('button', { name: 'Wyłącz i usuń kopie' }).click()
  await expect(cloud.getByRole('button', { name: 'Włącz kopię na Dysku' })).toBeVisible()
  expect(google.files.size).toBe(0)
})

test('Today warns about a browser that may delete the data, until "Later"', async ({ page }) => {
  await page.addInitScript(() => {
    if (!navigator.storage) return
    navigator.storage.persisted = async () => false
    navigator.storage.persist = async () => false
  })
  await installFakeSpeech(page, { live: true, wordDelayMs: 10 })
  await finishOnboarding(page)
  await expect(page.getByText('Przeglądarka może usunąć Twoje dane')).toHaveCount(0)
  await page.goto('./#/library/builtin%3Apl.chwala-ojcu')
  await page.getByRole('button', { name: 'Powiedz teraz' }).click()
  await page.getByRole('button', { name: 'Mów' }).click()
  await page.getByRole('button', { name: 'Rozumiem – dalej' }).click()
  await page.waitForURL(/summary$/)
  await page.goto('./#/')
  const warning = page.locator('.card', { hasText: 'Przeglądarka może usunąć Twoje dane' })
  // Where copies can save themselves Today offers that; on an iPhone, the backup in one tap (DECISIONS #174).
  const offer = (await page.evaluate(() => /iPhone/.test(navigator.userAgent)))
    ? warning.getByRole('button', { name: 'Zapisz w Plikach' })
    : warning.getByRole('link', { name: 'Włącz automatyczne kopie' })
  await expect(offer).toBeEnabled({ timeout: 20_000 })
  await warning.getByRole('button', { name: 'Później' }).click()
  await expect(warning).toHaveCount(0)
})
