import { expect, test } from '@playwright/test'
import { declineTour, finishOnboarding, installFakeSpeech, libraryReady } from './fakeSpeech.ts'

test.describe('onboarding', () => {
  test.use({ locale: 'en-US' })

  test('the browser language + a character + affirmations + goal 20 shape the library, the avatar and the Start button', async ({ page }) => {
    // Playwright's headless shell has no speech service and crashes on SpeechRecognition.available().
    await installFakeSpeech(page)
    await page.goto('./')
    // The language comes from the browser and can be changed right on the welcome step.
    await expect(page.getByRole('heading', { name: 'Speak it. Complete it.' })).toBeVisible()
    await expect(page.getByRole('radio', { name: 'English' })).toBeChecked()
    await page.getByRole('button', { name: 'Get started' }).click()
    await page.getByText('Michał', { exact: true }).click()
    await expect(page.getByRole('radio', { name: 'Michał' })).toBeChecked()
    await page.getByRole('button', { name: 'Next' }).click()
    await page.getByRole('radio', { name: /^Affirmations/ }).click()
    await page.getByRole('button', { name: 'Next' }).click()
    await expect(page.getByRole('heading', { name: 'Let’s test the microphone' })).toBeVisible()
    await page.getByRole('button', { name: 'Next' }).click()
    await page.getByRole('button', { name: '20 sentences' }).click()
    await page.getByRole('button', { name: 'Begin' }).click()

    await expect(page).toHaveURL(/#\/$/)
    await libraryReady(page)
    await declineTour(page)
    await expect(page.getByRole('link', { name: 'Your character: Michał' })).toBeVisible()
    await expect(page.getByText('Morning affirmations · 10 sentences')).toBeVisible()
    await expect(page.getByRole('progressbar', { name: 'Today’s goal' })).toHaveAttribute('aria-valuemax', '20')
    await page.getByRole('navigation').getByRole('link', { name: 'Library' }).click()
    await expect(page.getByRole('link', { name: /Morning/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /Ojcze nasz/ })).toHaveCount(0)
  })
})

test.describe('the first start’s language follows the country (DECISIONS #168)', () => {
  test.describe('in Poland, on a phone set to English', () => {
    test.use({ locale: 'en-US', timezoneId: 'Europe/Warsaw' })

    test('opens in Polish and offers English in English', async ({ page }) => {
      await installFakeSpeech(page)
      await page.goto('./')
      await expect(page.getByRole('heading', { name: 'Wypowiedz. Wypełnij.' })).toBeVisible()
      await expect(page.getByRole('radio', { name: 'Polski' })).toBeChecked()
      const hint = page.getByText('Prefer English? Choose “English” above.')
      await expect(hint).toBeVisible()
      await page.getByText('English', { exact: true }).click()
      await expect(page.getByRole('heading', { name: 'Speak it. Complete it.' })).toBeVisible()
      await expect(hint).toHaveCount(0)
    })
  })

  test.describe('abroad, with a Polish browser', () => {
    test.use({ locale: 'pl-PL', timezoneId: 'Europe/London' })

    test('stays Polish', async ({ page }) => {
      await installFakeSpeech(page)
      await page.goto('./')
      await expect(page.getByRole('heading', { name: 'Wypowiedz. Wypełnij.' })).toBeVisible()
      await expect(page.getByText(/^(Prefer English|Wolisz polski)/)).toHaveCount(0)
    })
  })

  test.describe('elsewhere, in a language the app does not speak', () => {
    test.use({ locale: 'de-DE', timezoneId: 'Europe/Berlin' })

    test('opens in English', async ({ page }) => {
      await installFakeSpeech(page)
      await page.goto('./')
      await expect(page.getByRole('heading', { name: 'Speak it. Complete it.' })).toBeVisible()
    })
  })
})

test.describe('data', () => {
  test.use({ locale: 'pl-PL', acceptDownloads: true })

  test('the installed app shell opens offline and explains that speech needs the internet', async ({ page, context, browserName }) => {
    test.skip(browserName === 'webkit', 'Playwright WebKit cannot reload through a service worker while emulating offline')
    await installFakeSpeech(page)
    await finishOnboarding(page)
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    await page.reload() // now controlled by the service worker
    await context.setOffline(true)
    await page.reload()
    await expect(page.getByRole('button', { name: 'Rozpocznij', exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Rozpocznij', exact: true }).click()
    await expect(page.getByText(/Jesteś offline/)).toBeVisible()
    await context.setOffline(false)
  })

  test('privacy policy is reachable from settings', async ({ page }) => {
    await finishOnboarding(page)
    await page.goto('./#/settings')
    const [policy] = await Promise.all([page.waitForEvent('popup'), page.getByRole('link', { name: 'Polityka prywatności' }).click()])
    await expect(policy.getByRole('heading', { name: 'Teleo – modlitwy i afirmacje' })).toBeVisible()
  })
})

test.describe('session builder', () => {
  test.use({ locale: 'pl-PL' })

  test('a new session with a repeated text shows the counter and plays with a repetition badge', async ({ page }) => {
    await installFakeSpeech(page)
    await finishOnboarding(page)
    await page.getByRole('navigation').getByRole('link', { name: 'Sesje' }).click()
    await page.getByRole('link', { name: 'Nowa sesja' }).click()
    await page.getByPlaceholder('np. Modlitwa wieczorna').fill('Wieczorna chwała')
    await page.getByRole('button', { name: 'Dodaj tekst' }).click()
    await page.getByRole('dialog').getByRole('button', { name: /^Chwała Ojcu(?! \()/ }).click()
    const repeat = page.getByRole('group', { name: 'Powtórzenia' })
    await repeat.getByRole('button', { name: 'Powtórzenia: +1' }).click()
    await repeat.getByRole('button', { name: 'Powtórzenia: +1' }).click()
    await expect(page.getByText('6 / 333 zdań')).toBeVisible()
    await page.getByRole('button', { name: 'Zapisz sesję' }).click()
    await expect(page).toHaveURL(/#\/sessions$/)
    const card = page.locator('.card', { hasText: 'Wieczorna chwała' })
    await expect(card).toContainText('6 zdań')
    await card.getByRole('button', { name: 'Rozpocznij' }).click()
    await expect(page.getByText('Chwała Ojcu · 1/3')).toBeVisible()
  })
})

test.describe('browser without Web Speech', () => {
  test.use({ locale: 'pl-PL' })

  test('Firefox explains the missing recogniser and points to the offline engine', async ({ page, browserName }) => {
    test.skip(browserName !== 'firefox', 'only Firefox ships without SpeechRecognition')
    await finishOnboarding(page) // no fake: the real browser API is used
    await page.getByRole('button', { name: 'Rozpocznij', exact: true }).click()
    await expect(page.getByText(/Ta przeglądarka nie rozpoznaje mowy/)).toBeVisible()
    await page.getByRole('link', { name: /Ustawienia|Whisper/ }).first().click()
    await expect(page).toHaveURL(/#\/settings\?section=engine/)
    // The engine fold opens for the link (DECISIONS #161): the offline engine is in sight.
    await expect(page.locator('#engine')).toHaveAttribute('open', '')
  })
})

test.describe('one language at a time', () => {
  test.use({ locale: 'pl-PL' })

  test('Polish shows only Polish prayers; switching to English shows only English ones', async ({ page }) => {
    await finishOnboarding(page)
    await page.getByRole('navigation').getByRole('link', { name: 'Biblioteka' }).click()
    await expect(page.getByRole('link', { name: /^Ojcze nasz(?! \()/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /Lord’s Prayer|Glory Be/ })).toHaveCount(0)
    await page.getByRole('navigation').getByRole('link', { name: 'Sesje' }).click()
    await expect(page.getByRole('heading', { name: 'Poranne afirmacje' })).toBeVisible()
    await expect(page.getByRole('heading', { name: /Psalm 91|Morning affirmations/ })).toHaveCount(0)

    await page.getByRole('navigation').getByRole('link', { name: 'Ustawienia' }).click()
    await page.getByText('English', { exact: true }).click()
    await page.getByRole('navigation').getByRole('link', { name: 'Library' }).click()
    await expect(page.getByRole('link', { name: /Lord’s Prayer/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /Ojcze nasz/ })).toHaveCount(0)
    await page.getByRole('navigation').getByRole('link', { name: 'Today' }).click()
    await expect(page.getByText(/Morning affirmations · 10 sentences/)).toBeVisible()
  })
})

test.describe('onboarding in an app’s built-in browser on Android (DECISIONS #187)', () => {
  test.use({
    locale: 'pl-PL',
    // A phone screen with the app's own bar over the page.
    viewport: { width: 393, height: 700 },
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; 2201116PG Build/UKQ1.230917.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 [FB_IAB/Orca-Android;FBAV/480.0.0.0;]',
  })

  test('the buttons stay in sight, and the microphone step leads to Chrome without asking the browser about speech', async ({ page }) => {
    // The WebView's recogniser: there, and fatal to ask. Here it only counts how often it was touched.
    await page.addInitScript(() => {
      const touched = { count: 0 }
      ;(window as unknown as { __speechTouched: typeof touched }).__speechTouched = touched
      class WebViewRecognition {
        constructor() {
          touched.count++
        }
        static async available() {
          touched.count++
          return 'unavailable'
        }
      }
      Object.assign(window, { SpeechRecognition: WebViewRecognition, webkitSpeechRecognition: WebViewRecognition })
    })
    await page.goto('./')
    await page.getByRole('button', { name: 'Zaczynamy' }).click()
    await page.getByRole('button', { name: 'Dalej' }).click()
    // The tallest step: four choices and the grammatical form under them.
    await page.getByRole('radio', { name: /^Jedno i drugie/ }).click()
    await expect(page.getByText('Polskie afirmacje mają rodzaj')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Dalej' })).toBeInViewport({ ratio: 1 })
    await page.getByRole('button', { name: 'Dalej' }).click()

    await expect(page.getByRole('heading', { name: 'Mikrofon czeka w Chrome' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Otwórz w Chrome' })).toHaveAttribute('href', /^intent:\/\/localhost.*package=com\.android\.chrome/)
    expect(await page.evaluate(() => (window as unknown as { __speechTouched: { count: number } }).__speechTouched.count)).toBe(0)
    // Nothing forces the way out: the set-up can still be finished here.
    await page.getByRole('button', { name: 'Dalej' }).click()
    await expect(page.getByRole('heading', { name: 'Ile zdań dziennie?' })).toBeVisible()
  })
})
