import { expect, test } from '@playwright/test'
import { finishOnboarding, installFakeSpeech } from './fakeSpeech.ts'

test.use({ locale: 'en-US' })

test('the library finds a prayer by need, and the filter survives opening it and coming back', async ({ page }) => {
  await installFakeSpeech(page)
  await finishOnboarding(page)
  await page.getByRole('navigation').getByRole('link', { name: 'Library' }).click()

  await expect(page.getByRole('heading', { name: 'What do you pray for?' })).toBeVisible()
  await page.getByRole('group', { name: 'Area of life' }).getByRole('button', { name: /^Health & body/ }).click()
  await page.getByRole('group', { name: 'Need' }).getByRole('button', { name: /^Sleep & nightmares/ }).click()
  await expect(page).toHaveURL(/#\/library\?area=health&need=sleep$/)
  await expect(page.getByRole('status')).toHaveText('9 texts')

  // The text names what it is prayed for.
  await page.getByRole('link', { name: /Against Nightmares and Night Attacks/ }).click()
  await expect(page.getByRole('heading', { name: 'Prayed for' })).toBeVisible()
  await page.getByRole('link', { name: 'Back', exact: true }).click()
  await expect(page).toHaveURL(/#\/library\?area=health&need=sleep$/)
  await expect(page.getByRole('button', { name: /^Sleep & nightmares/ })).toHaveAttribute('aria-pressed', 'true')

  // A need on a text page is a link to the library filtered by it.
  await page.getByRole('link', { name: /Against Nightmares and Night Attacks/ }).click()
  await page.getByRole('link', { name: 'Spiritual warfare', exact: true }).click()
  await expect(page).toHaveURL(/#\/library\?need=warfare$/)
  await expect(page.getByRole('button', { name: /^Deliverance & protection/ })).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page).toHaveURL(/#\/library$/)
  await expect(page.getByRole('group', { name: 'Need' })).toHaveCount(0)
})

test('search takes words in any order, puts the best match first, and a text page leads to more for its needs', async ({
  page,
}) => {
  await installFakeSpeech(page)
  await finishOnboarding(page)
  await page.getByRole('navigation').getByRole('link', { name: 'Library' }).click()

  await page.getByRole('searchbox', { name: 'Search' }).fill('spouse spirit')
  await expect(page).toHaveURL(/#\/library\?q=spouse\+spirit$/)
  const cards = page.getByRole('main').getByRole('listitem')
  await expect(cards.first()).toContainText('Against Spirit Spouses Fighting My Marriage')
  await expect(cards.nth(1)).toContainText(/Spirit Spouse/)

  // A need's name is searchable too: nothing in this title says "nightmares".
  await page.getByRole('searchbox', { name: 'Search' }).fill('nightmares')
  await expect(page.getByRole('link', { name: /A Night Prayer/ })).toBeVisible()

  await page.getByRole('searchbox', { name: 'Search' }).fill('spouse spirit')
  await cards.first().getByRole('link').click()
  const related = page.getByRole('region', { name: 'More for this need' })
  // One part of another prayer in parts, not all of them (DECISIONS #144).
  const divorcing = 'Against Spirit Husbands and Wives: Divorcing the Spirit Spouse'
  await expect(related.getByRole('link', { name: divorcing })).toBeVisible()
  await expect(related.getByRole('link', { name: /Against Spirit Husbands and Wives/ })).toHaveCount(1)
  await related.getByRole('link', { name: divorcing }).click()
  await expect(page.getByRole('heading', { level: 1, name: divorcing })).toBeVisible()
  // The way back still leads to the search the first text was found by.
  await page.getByRole('link', { name: 'Back', exact: true }).click()
  await expect(page).toHaveURL(/#\/library\?q=spouse\+spirit$/)
})

test('a stronghold is found by its name, and its page says what to read before praying (DECISIONS #132)', async ({ page }) => {
  await installFakeSpeech(page)
  await finishOnboarding(page)
  await page.getByRole('navigation').getByRole('link', { name: 'Library' }).click()
  await page.getByRole('searchbox', { name: 'Search' }).fill('paranoia')
  await expect(page.getByRole('main').getByRole('listitem').first()).toContainText('Against the Stronghold of Paranoia')

  await page.getByRole('link', { name: /Against the Stronghold of Paranoia/ }).click()
  const note = page.getByRole('region', { name: 'Before you pray' })
  await expect(note).toContainText('Proverbs 18:11')
  // A full prayer since DECISIONS #139: no longer "start with the method prayer".
  await expect(note).toContainText('so you can pray it on its own')
  await expect(page.getByRole('link', { name: 'Strongholds & bad patterns', exact: true })).toBeVisible()
  // The note is read, never said: the sentences start with the prayer itself.
  const text = page.getByRole('region', { name: 'Text', exact: true })
  await expect(text.getByRole('listitem').first()).toContainText('Dear Father, thank You that these words could be spoken to me.')
  await expect(text).not.toContainText('Proverbs')
})

test('a prayer in parts is one card, its parts lead from one to the next, and the summary to the next part (DECISIONS #144)', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await installFakeSpeech(page, { live: true, wordDelayMs: 20 })
  await finishOnboarding(page)
  await page.getByRole('navigation').getByRole('link', { name: 'Library' }).click()

  // The chip lists the prayers in parts only, each as one card.
  await page.getByRole('button', { name: /^In parts/ }).click()
  await expect(page).toHaveURL(/#\/library\?sets=1$/)
  const poverty = page.locator('[data-set="points-against-poverty"]')
  await expect(poverty).toContainText('21 parts')
  await page.getByRole('button', { name: /^In parts/ }).click()

  // A search opens the card on the part that answers it.
  await page.getByRole('searchbox', { name: 'Search' }).fill('inherited poverty')
  await poverty.getByRole('link', { name: /Power over Inherited Poverty/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Against Poverty: Power over Inherited Poverty' })).toBeVisible()
  const parts = page.getByRole('region', { name: 'Parts of this prayer' })
  await expect(parts).toContainText('Part 8 of 21 · Against Poverty')
  await parts.getByRole('link', { name: 'Next part' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Against Poverty: Deliverance from Its Spirit' })).toBeVisible()
  await parts.getByRole('link', { name: 'Previous part' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Against Poverty: Power over Inherited Poverty' })).toBeVisible()

  // Said through, the part leads on to the next one.
  await page.getByRole('button', { name: 'Say it now' }).click()
  await page.getByRole('button', { name: 'Speak' }).click()
  await page.getByRole('button', { name: 'I understand — continue' }).click()
  await page.waitForURL(/summary$/, { timeout: 60_000 })
  await expect(page.getByText('Part 8 of 21 · Against Poverty')).toBeVisible()
  await page.getByRole('button', { name: 'Next part' }).click()
  await expect(page.getByTestId('segment-text')).toBeVisible()
  await expect(page.getByText('Against Poverty: Deliverance from Its Spirit')).toBeVisible()
})

test('once a prayer is said, the library lists the said and the not yet said apart (DECISIONS #152)', async ({ page }) => {
  test.setTimeout(120_000)
  await installFakeSpeech(page, { live: true, wordDelayMs: 20 })
  await finishOnboarding(page)
  await page.getByRole('navigation').getByRole('link', { name: 'Library' }).click()
  // Nothing said yet: nothing to tell apart.
  await expect(page.getByRole('group', { name: 'Narrow the list' }).getByRole('button', { name: /^Said/ })).toHaveCount(0)

  await page.goto('./#/library/builtin:en.glory-be')
  await page.getByRole('button', { name: 'Say it now' }).click()
  await page.getByRole('button', { name: 'Speak' }).click()
  await page.getByRole('button', { name: 'I understand — continue' }).click()
  await page.waitForURL(/summary$/, { timeout: 60_000 })

  await page.goto('./#/library')
  const said = page.getByRole('group', { name: 'Narrow the list' })
  await said.getByRole('button', { name: /^Said 1$/ }).click()
  await expect(page).toHaveURL(/#\/library\?said=yes$/)
  await expect(page.getByRole('status')).toHaveText('1 text')
  await expect(page.getByRole('link', { name: /Glory Be/ })).toBeVisible()

  // The other chip swaps the list; the filter survives opening a text and coming back.
  await said.getByRole('button', { name: /^Not said yet/ }).click()
  await expect(page).toHaveURL(/#\/library\?said=no$/)
  await expect(said.getByRole('button', { name: /^Said/ })).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('link', { name: /Glory Be/ })).toHaveCount(0)
  await page.getByRole('searchbox', { name: 'Search' }).fill('lord prayer')
  await expect(page).toHaveURL(/said=no/)
  // The debounced search settles before a result is opened (a list still changing would move the link away).
  await expect(page).toHaveURL(/said=no.*q=|q=.*said=no/)
  await page.getByRole('link', { name: /The Lord’s Prayer/ }).first().click()
  await expect(page).toHaveURL(/#\/library\/builtin/)
  // Exact: a library title such as “Taking Back My Wealth” holds the word too.
  await page.getByRole('link', { name: 'Back', exact: true }).click()
  await expect(said.getByRole('button', { name: /^Not said yet/ })).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page).toHaveURL(/#\/library$/)
})

test('search and filters stay in sight while the list scrolls, and a filter set down there starts the list again (DECISIONS #153)', async ({
  page,
}) => {
  await finishOnboarding(page)
  await page.getByRole('navigation').getByRole('link', { name: 'Library' }).click()
  const search = page.getByRole('searchbox', { name: 'Search' })
  const bar = page.getByRole('group', { name: 'Narrow the list' })
  // The list renders after the screen: scroll until the page is long enough.
  await expect
    .poll(() =>
      page.evaluate(() => {
        window.scrollTo(0, 4000)
        return window.scrollY
      }),
    )
    .toBeGreaterThan(2000)
  await expect(search).toBeInViewport()
  await expect(bar.getByRole('button', { name: /^Filters/ })).toBeInViewport()

  // Under the ribbons, never behind them; in the app bar's place.
  const top = await search.evaluate((element) => element.getBoundingClientRect().top)
  const ribbons = await page.locator('.share-strip').evaluate((element) => element.getBoundingClientRect().bottom)
  expect(top).toBeGreaterThanOrEqual(ribbons - 1)

  await bar.getByRole('button', { name: /^In parts/ }).click()
  await expect(page).toHaveURL(/#\/library\?sets=1$/)
  await expect(page.locator('[data-set]').first()).toBeInViewport()
})

test('the text picker of a new session narrows the list by need', async ({ page }) => {
  await installFakeSpeech(page)
  await finishOnboarding(page)
  await page.goto('./#/sessions/new')
  await page.getByRole('button', { name: 'Add text' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('combobox', { name: 'What it is for' }).selectOption({ label: 'Sleep & nightmares (9)' })
  await expect(dialog.getByRole('listitem')).toHaveCount(9)
  await dialog.getByRole('button', { name: /Against Nightmares and Night Attacks/ }).click()
  await expect(page.getByText('28 / 333 sentences')).toBeVisible()
})

test.describe('in Polish', () => {
  test.use({ locale: 'pl-PL' })

  test('search finds other forms of a word typed without diacritics, need names, and leads to more for the need', async ({
    page,
  }) => {
    await installFakeSpeech(page)
    await finishOnboarding(page)
    await page.getByRole('navigation').getByRole('link', { name: 'Biblioteka' }).click()
    const search = page.getByRole('searchbox', { name: 'Szukaj' })
    const cards = page.getByRole('main').getByRole('listitem')

    // "dlugi" (no ł, another form) still finds the prayer about debts, first.
    await search.fill('dlugi')
    await expect(cards.first()).toContainText('O uwolnienie od długów')

    // A need's name is searchable too: the title of the evening prayer says nothing of nightmares.
    await search.fill('koszmary')
    await expect(page.getByRole('link', { name: /Modlitwa wieczorna/ })).toBeVisible()

    // Words in any order and in other forms: titles naming a spirit spouse come first.
    await search.fill('małżonek duchowy')
    const spiritSpouse = /duchow\p{L}* małżon|małżon\p{L}* duchow/u
    await expect(cards.nth(0)).toContainText(spiritSpouse)
    await expect(cards.nth(1)).toContainText(spiritSpouse)
    const listUrl = page.url()

    await page.getByRole('link', { name: /Przeciw duchowym małżonkom atakującym moje małżeństwo/ }).click()
    const related = page.getByRole('region', { name: 'Więcej w tej intencji' })
    await related.getByRole('link', { name: /Przeciw duchowym mężom i żonom: koniec każdego złego małżeństwa/ }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Przeciw duchowym mężom i żonom: koniec każdego złego małżeństwa' })).toBeVisible()
    await page.getByRole('link', { name: 'Wstecz' }).click()
    await expect(page).toHaveURL(listUrl)
  })

  test('finds a stronghold by another form of its name and shows the note in Polish', async ({ page }) => {
    await installFakeSpeech(page)
    await finishOnboarding(page)
    await page.getByRole('navigation').getByRole('link', { name: 'Biblioteka' }).click()
    await page.getByRole('searchbox', { name: 'Szukaj' }).fill('paranoja')
    await page.getByRole('link', { name: /Przeciw warowni paranoi/ }).click()
    const note = page.getByRole('region', { name: 'Zanim zaczniesz' })
    await expect(note).toContainText('Prz 18,11')
    await expect(note).toContainText('możesz się nią modlić samodzielnie')
    await expect(page.getByRole('link', { name: 'Warownie i złe wzorce', exact: true })).toBeVisible()
  })
})

test('the Jesus Prayer in counts: 333 sentences in one text and in one session (DECISIONS #183)', async ({ page }) => {
  test.skip(test.info().project.name !== 'desktop-en')
  await installFakeSpeech(page)
  await finishOnboarding(page)
  await page.goto('#/library?q=jesus+prayer')
  await expect(page.getByRole('link', { name: /The Jesus Prayer – 77 times/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /The Jesus Prayer – 150 times/ })).toBeVisible()
  await page.getByRole('link', { name: /The Jesus Prayer – 333 times/ }).click()
  await expect(page.getByText('Lord Jesus Christ, Son of God, have mercy on me, a sinner.', { exact: true })).toHaveCount(333)
  await page.getByRole('button', { name: 'Say it now' }).click()
  await expect(page).toHaveURL(/#\/play\//)
  await expect(page.getByText('1/333', { exact: true })).toBeVisible()
})
