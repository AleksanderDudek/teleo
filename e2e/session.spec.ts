import { expect, test, type Page } from '@playwright/test'
import { closeFanfare, declineTour, finishOnboarding, installFakeSpeech, libraryReady, switchOffCelebrations } from './fakeSpeech.ts'

/** Builds and starts a session with a repeated prayer: Our Father, then Glory Be ten times — 4 + 2 × 10 sentences. */
async function startPrayers(page: Page) {
  await page.getByRole('navigation').getByRole('link', { name: 'Sesje' }).click()
  await page.getByRole('link', { name: 'Nowa sesja' }).click()
  await page.getByPlaceholder('np. Modlitwa wieczorna').fill('Moja chwała')
  for (const title of ['Ojcze nasz', 'Chwała Ojcu']) {
    await page.getByRole('button', { name: 'Dodaj tekst' }).click()
    await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${title}(?! \\()`) }).first().click()
  }
  const repeat = page.getByRole('group', { name: 'Powtórzenia' }).last()
  for (let n = 1; n < 10; n++) await repeat.getByRole('button', { name: 'Powtórzenia: +1' }).click()
  await expect(page.getByText('24 / 150 zdań')).toBeVisible()
  await page.getByRole('button', { name: 'Zapisz sesję' }).click()
  await expect(page).toHaveURL(/#\/sessions$/)
  await page.locator('.card', { hasText: 'Moja chwała' }).getByRole('button', { name: 'Rozpocznij' }).click()
  await expect(page).toHaveURL(/#\/play\//)
}

test.describe('tap mode', () => {
  test.use({ locale: 'pl-PL' })

  test('a PL session with a repeated prayer runs end to end with correct counters', async ({ page }, testInfo) => {
    test.setTimeout(180_000)
    await installFakeSpeech(page)
    await finishOnboarding(page)
    await page.screenshot({ path: testInfo.outputPath('today.png'), fullPage: true })

    await startPrayers(page)
    await expect(page.getByTestId('segment-text')).toContainText('Ojcze nasz')
    await page.getByRole('switch', { name: 'Na żywo' }).click() // live listening is the default
    await expect(page.getByRole('switch', { name: 'Na żywo' })).toHaveAttribute('aria-checked', 'false')
    await page.screenshot({ path: testInfo.outputPath('player.png') })

    const mic = page.getByRole('button', { name: 'Mów' })
    await mic.click()
    await page.getByRole('button', { name: 'Rozumiem – dalej' }).click() // first-use privacy notice

    for (let next = 2; next <= 24; next++) {
      await expect(page.getByRole('progressbar', { name: `Zdanie ${next} z 24` })).toBeVisible({ timeout: 10_000 })
      await expect(mic).toBeEnabled({ timeout: 10_000 })
      await mic.click()
    }
    await page.waitForURL(/summary$/, { timeout: 20_000 })
    await expect(page.getByText('24/24')).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('summary.png'), fullPage: true })

    await page.getByRole('link', { name: 'Wróć do ekranu Dziś' }).click()
    await page.getByRole('navigation').getByRole('link', { name: 'Biblioteka' }).click()
    await page.getByRole('link', { name: /^Chwała Ojcu(?! \()/ }).first().click()
    // Progress is folded under the text (DECISIONS #128): its summary counts, and it opens to the statistics.
    const progress = page.getByText('Twoje postępy z tym tekstem')
    await expect(page.getByText(/^10 powtórzeń · ostatnio:/)).toBeVisible()
    await progress.click()
    await expect(page.getByRole('term').filter({ hasText: 'Powtórzenia' }).locator('..')).toContainText('10')

    // Its own history: the session in which it was said, counting its sentences (DECISIONS #129).
    await page.getByRole('link', { name: /Historia tego tekstu/ }).click()
    await expect(page).toHaveURL(/#\/progress\/history\?text=builtin%3Apl\.chwala-ojcu$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chwała Ojcu')
    await expect(page.getByRole('link', { name: 'Moja chwała' }).first()).toBeVisible()
  })
})

test.describe('live mode', () => {
  test.use({ locale: 'pl-PL' })

  test('a PL session with a repeated prayer completes hands-free, sentence after sentence', async ({ page }, testInfo) => {
    test.setTimeout(180_000)
    await installFakeSpeech(page, { live: true, wordDelayMs: 25 })
    await finishOnboarding(page)
    await startPrayers(page)
    await expect(page.getByRole('switch', { name: 'Na żywo' })).toBeVisible()
    await page.getByRole('button', { name: 'Mów' }).click()
    await page.getByRole('button', { name: 'Rozumiem – dalej' }).click()
    await expect(page.getByText('Chwała Ojcu · 3/10')).toBeVisible({ timeout: 60_000 })
    await page.screenshot({ path: testInfo.outputPath('live-player.png') })
    await page.waitForURL(/summary$/, { timeout: 120_000 })
    await expect(page.getByText('24/24')).toBeVisible()
    await expect(page.getByText('100%', { exact: true })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('live-summary.png'), fullPage: true })

    await page.getByRole('link', { name: 'Wróć do ekranu Dziś' }).click()
    await page.getByRole('navigation').getByRole('link', { name: 'Postępy' }).click()
    await expect(page.getByRole('heading', { name: 'Twój ogród' })).toBeVisible()
    await page.waitForTimeout(1200) // let entrance animations settle for the screenshot
    await page.screenshot({ path: testInfo.outputPath('progress.png'), fullPage: true })
  })

  test('the daily goal plays the fanfare, pauses the microphone and listens again after Amen (DECISIONS #159)', async ({ page }, testInfo) => {
    test.setTimeout(180_000)
    await installFakeSpeech(page, { live: true, wordDelayMs: 25 })
    await finishOnboarding(page)
    await startPrayers(page)
    await page.getByRole('button', { name: 'Mów' }).click()
    await page.getByRole('button', { name: 'Rozumiem – dalej' }).click()

    const fanfare = page.getByTestId('goal-fanfare')
    await expect(fanfare.getByRole('heading', { name: 'Cel dzienny osiągnięty! Alleluja!' })).toBeVisible({ timeout: 60_000 })
    await expect(fanfare.getByText('+50 XP')).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('fanfare.png') })
    const startsDuringFanfare = await page.evaluate(() => (window as unknown as { __fakeSpeech: { started: number } }).__fakeSpeech.started)

    await closeFanfare(page)
    // The live recognition starts again by itself: no tap on the microphone.
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __fakeSpeech: { started: number } }).__fakeSpeech.started))
      .toBeGreaterThan(startsDuringFanfare)
    await page.waitForURL(/summary$/, { timeout: 120_000 })
    await expect(page.getByText('24/24')).toBeVisible()
  })

  test('every achievement pops up: the microphone waits, listens again by itself, and the end’s pop up over the summary (DECISIONS #167)', async ({ page }, testInfo) => {
    test.setTimeout(240_000)
    await installFakeSpeech(page, { live: true, wordDelayMs: 25 })
    await finishOnboarding(page, { celebrations: true })
    await startPrayers(page)
    await page.getByRole('button', { name: 'Mów' }).click()
    await page.getByRole('button', { name: 'Rozumiem – dalej' }).click()
    const started = () => page.evaluate(() => (window as unknown as { __fakeSpeech: { started: number } }).__fakeSpeech.started)

    // The Lord's Prayer said in full (sentence 4) is the first achievement of this install.
    const popup = page.getByTestId('achievement-celebration')
    await expect(popup.getByRole('heading', { name: 'Na początku było Słowo' })).toBeVisible({ timeout: 60_000 })
    await expect(popup.getByText('Ojcze nasz – wypowiedziany w całości')).toBeVisible()
    await expect(popup.getByText(/^\+\d+ XP$/)).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('achievement.png') })
    const startsDuring = await started()
    // It moves on by itself, and the live recognition starts again: no tap anywhere.
    await expect(popup).toHaveCount(0, { timeout: 30_000 })
    await expect.poll(started).toBeGreaterThan(startsDuring)

    // The rest of the session: the goal's fanfare and more pop-ups, each passed on with its button.
    const onwards = page.getByRole('button', { name: /^(Amen, dalej|Dalej|Chwała Bogu!)$/ })
    while (!/summary$/.test(page.url())) {
      if (await onwards.isVisible()) await onwards.click().catch(() => {})
      await page.waitForTimeout(200)
    }
    // The first finished session pops up over the summary.
    await expect(popup.getByRole('heading', { name: 'Pierwszy krok' })).toBeVisible({ timeout: 10_000 })
    await page.screenshot({ path: testInfo.outputPath('achievement-summary.png') })
    while (await popup.isVisible()) {
      await popup.getByRole('button').last().click().catch(() => {})
      await page.waitForTimeout(100)
    }
    await expect(page.getByText('24/24')).toBeVisible()
  })

  test('strict: a slipped sentence repeated at once counts as one failed and one accepted attempt', async ({ page }) => {
    test.setTimeout(180_000)
    await installFakeSpeech(page, { live: true, wordDelayMs: 25 })
    await finishOnboarding(page)
    // Gentle checking, the default, forgives a fresh start (DECISIONS #146); strict counts the slip as a try (#133).
    await page.getByRole('navigation').getByRole('link', { name: 'Ustawienia' }).click()
    await page.getByText('Ściśle', { exact: true }).click()
    await expect(page.getByRole('radio', { name: 'Ściśle' })).toBeChecked()
    await startPrayers(page)
    await page.evaluate(() => {
      const fake = (window as unknown as { __fakeSpeech: { queue: string[] } }).__fakeSpeech
      fake.queue.push('Ojcze nasz któryś jest bardzo w niebie')
    })
    await page.getByRole('button', { name: 'Mów' }).click()
    await page.getByRole('button', { name: 'Rozumiem – dalej' }).click()
    await page.waitForURL(/summary$/, { timeout: 120_000 })
    await expect(page.getByText('24/24')).toBeVisible()
    await expect(page.getByText('96%', { exact: true })).toBeVisible() // 23 of 24 on the first try
  })
})

test.describe('memory mode', () => {
  test.use({ locale: 'pl-PL' })

  test('a text said from memory at the hidden level earns “Wypisane na sercu”', async ({ page }) => {
    test.setTimeout(120_000)
    await installFakeSpeech(page, { live: true, wordDelayMs: 20 })
    await finishOnboarding(page)
    await page.getByRole('navigation').getByRole('link', { name: 'Biblioteka' }).click()
    await page.getByRole('link', { name: /^Chwała Ojcu(?! \()/ }).click()
    await page.getByRole('button', { name: 'Z pamięci' }).click()
    await page.getByText('Tekst ukryty', { exact: true }).click()
    await page.getByRole('button', { name: 'Rozpocznij' }).click()
    await expect(page).toHaveURL(/#\/play\//)
    await expect(page.getByText('Z pamięci · Tekst ukryty')).toBeVisible()
    await expect(page.getByTestId('segment-text')).not.toContainText('Chwała')
    // The fake speaker knows the prayer by heart even though the screen shows only dots.
    await page.evaluate(() => {
      const fake = (window as unknown as { __fakeSpeech: { queue: string[] } }).__fakeSpeech
      fake.queue.push('Chwała Ojcu i Synowi, i Duchowi Świętemu.', 'Jak była na początku, teraz i zawsze, i na wieki wieków. Amen.')
    })
    await page.getByRole('button', { name: 'Mów' }).click()
    await page.getByRole('button', { name: 'Rozumiem – dalej' }).click()
    await page.waitForURL(/summary$/, { timeout: 60_000 })
    await expect(page.getByText('Wypisane na sercu', { exact: true })).toBeVisible()
  })
})

test.describe('English', () => {
  test.use({ locale: 'en-US' })

  test('an EN “Morning affirmations” session completes hands-free', async ({ page }) => {
    test.setTimeout(120_000)
    await installFakeSpeech(page, { live: true, wordDelayMs: 20 })
    await page.goto('./')
    await page.getByRole('button', { name: 'Get started' }).click()
    await page.getByRole('button', { name: 'Next' }).click()
    await page.getByRole('radio', { name: /^Affirmations/ }).click()
    await page.getByRole('button', { name: 'Skip' }).click()
    await libraryReady(page)
    await declineTour(page)
    await switchOffCelebrations(page)
    await expect(page.getByText('Morning affirmations · 10 sentences')).toBeVisible()
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await expect(page.getByTestId('segment-text')).toHaveText('I am calm and focused.')
    await page.getByRole('button', { name: 'Speak' }).click()
    await page.getByRole('button', { name: 'I understand — continue' }).click()
    await page.waitForURL(/summary$/, { timeout: 60_000 })
    await expect(page.getByText('10/10')).toBeVisible()
    await expect(page.getByText('In the Beginning Was the Word')).toBeVisible()
  })
})

test.describe('how sentences are checked (DECISIONS #133)', () => {
  test.use({ locale: 'pl-PL' })
  // 19 of 23 words (82 %): enough for gentle checking; strict needs 21 on the first try, 19 on the second.
  const almost = 'ojcze nasz któryś jest w niebie święć się imię twoje przyjdź twoje bądź twoja jako w niebie na ziemi'

  const openOurFather = async (page: Page, texts: string[]) => {
    await page.getByRole('navigation').getByRole('link', { name: 'Biblioteka' }).click()
    await page.getByRole('link', { name: /^Ojcze nasz(?! \()/ }).click()
    await page.getByRole('button', { name: 'Powiedz teraz' }).click()
    await page.getByRole('switch', { name: 'Na żywo' }).click()
    await page.evaluate((queued) => {
      const fake = (window as unknown as { __fakeSpeech: { queue: string[] } }).__fakeSpeech
      fake.queue.push(...queued)
    }, texts)
  }

  test('gentle by default: a sentence missing four words passes at once, for its share of the points', async ({ page }) => {
    test.setTimeout(120_000)
    await installFakeSpeech(page)
    await finishOnboarding(page)
    await openOurFather(page, [almost])
    await page.getByRole('button', { name: 'Mów' }).click()
    await page.getByRole('button', { name: 'Rozumiem – dalej' }).click()
    await expect(page.getByText('82% słów')).toBeVisible()
    await expect(page.getByRole('progressbar', { name: 'Zdanie 2 z 4' })).toBeVisible({ timeout: 10_000 })
  })

  test('gentle: words of your own between the words do not fail the sentence (DECISIONS #146)', async ({ page }) => {
    test.setTimeout(120_000)
    await installFakeSpeech(page)
    await finishOnboarding(page)
    const own = 'ojcze nasz dobry Boże któryś jest w niebie święć się imię twoje przyjdź królestwo twoje bądź wola twoja jako w niebie tak i na ziemi amen'
    await openOurFather(page, [own])
    await page.getByRole('button', { name: 'Mów' }).click()
    await page.getByRole('button', { name: 'Rozumiem – dalej' }).click()
    await expect(page.getByRole('progressbar', { name: 'Zdanie 2 z 4' })).toBeVisible({ timeout: 10_000 })
    await expect(page.getByTestId('player-feedback').locator('.card')).toHaveCount(0)
  })

  test('the end of a prayer shows how it went, and its page keeps the last times (DECISIONS #148)', async ({ page }, testInfo) => {
    test.setTimeout(120_000)
    await installFakeSpeech(page)
    await finishOnboarding(page)
    await openOurFather(page, [
      'ojcze nasz dobry Boże któryś jest w niebie święć się imię twoje przyjdź królestwo twoje bądź wola twoja jako w niebie tak i na ziemi',
      'chleba naszego powszedniego daj nam dzisiaj',
      // "nasze" left out: a slip, still 10 of 11 words.
      'i odpuść nam winy jako i my odpuszczamy naszym winowajcom',
      'i nie wódź nas na pokuszenie ale nas zbaw ode złego amen',
    ])
    const mic = page.getByRole('button', { name: 'Mów' })
    await mic.click()
    await page.getByRole('button', { name: 'Rozumiem – dalej' }).click()
    for (const sentence of [2, 3, 4]) {
      await expect(page.getByRole('progressbar', { name: `Zdanie ${sentence} z 4` })).toBeVisible({ timeout: 10_000 })
      await mic.click()
    }
    await page.waitForURL(/summary$/, { timeout: 30_000 })

    const review = page.getByRole('region', { name: 'Jak poszło' })
    await expect(review).toContainText('4 zdania · 1 potknięcie · 2 słowa od siebie')
    // Words of one's own in grey, inside the sentence where they were said; the word left out struck through.
    await expect(review.getByText('+dobry')).toBeVisible()
    await expect(review.locator('.line-through', { hasText: 'nasze' })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('review-summary.png'), fullPage: true })
    await review.getByRole('button', { name: 'Tylko potknięcia' }).click()
    await expect(review.locator('li')).toHaveCount(1)
    await expect(review.locator('li')).toContainText('winowajcom')

    await page.goto('./#/library/builtin%3Apl.ojcze-nasz')
    const last = page.getByRole('region', { name: 'Twoje ostatnie pięć razy' })
    await expect(last.locator('details')).toHaveCount(1)
    await expect(last).toContainText('Ojcze nasz · 1 potknięcie · 2 słowa od siebie')
  })

  test('strict, chosen in Settings: the same sentence fails at 90 % and passes on the next try at 80 %', async ({ page }, testInfo) => {
    test.setTimeout(120_000)
    await installFakeSpeech(page)
    await finishOnboarding(page)
    await page.getByRole('navigation').getByRole('link', { name: 'Ustawienia' }).click()
    await page.getByText('Ściśle', { exact: true }).click()
    await expect(page.getByRole('radio', { name: 'Ściśle' })).toBeChecked()
    await expect(page.getByText('za pierwszym razem potrzeba 90% jego słów')).toBeVisible()
    await openOurFather(page, [almost, almost])

    const mic = page.getByRole('button', { name: 'Mów' })
    await mic.click()
    await page.getByRole('button', { name: 'Rozumiem – dalej' }).click()
    await expect(page.getByText('Dopasowano 82% słów – potrzeba 90%.')).toBeVisible()
    await expect(page.getByText('Następna próba: wystarczy 80% słów.')).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('ladder-feedback.png'), fullPage: true })

    await expect(mic).toBeEnabled()
    await mic.click()
    await expect(page.getByRole('progressbar', { name: 'Zdanie 2 z 4' })).toBeVisible({ timeout: 10_000 })
  })
})
