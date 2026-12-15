import { expect, test } from '@playwright/test'
import { finishOnboarding, installFakeSpeech } from './fakeSpeech.ts'

test.use({ locale: 'en-US' })

/** The start of a sentence as a pattern (its words hold `;` and `:`, nothing a pattern reads, but escaped anyway). */
const startOf = (sentence: string) => new RegExp(sentence.slice(0, 20).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))

test('a starred prayer is listed among the favourites, and starred sentences make an own prayer (DECISIONS #154)', async ({ page }) => {
  await installFakeSpeech(page)
  await finishOnboarding(page)
  await page.getByRole('navigation').getByRole('link', { name: 'Library' }).click()
  // Nothing starred yet: no favourites chip.
  await expect(page.getByRole('group', { name: 'Narrow the list' }).getByRole('button', { name: /^Favourites/ })).toHaveCount(0)

  await page.getByRole('searchbox', { name: 'Search' }).fill('Psalm 23')
  await page.getByRole('link', { name: /^Psalm 23/ }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Psalm 23' })).toBeVisible()

  const star = page.locator('header').getByRole('button', { name: 'Favourite', exact: true })
  await expect(star).toHaveAttribute('aria-pressed', 'false')
  await star.click()
  await expect(star).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Added to favourites')).toBeVisible()

  const sentences = page.getByRole('region', { name: 'Text', exact: true }).getByRole('listitem')
  const first = (await sentences.nth(0).locator('p').innerText()).trim()
  const third = (await sentences.nth(2).locator('p').innerText()).trim()
  await page.getByRole('button', { name: 'Favourite sentence 3' }).click()
  await page.getByRole('button', { name: 'Favourite sentence 1' }).click()
  await expect(page.getByRole('button', { name: 'Favourite sentence 1' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'Favourite sentence 2' })).toHaveAttribute('aria-pressed', 'false')

  // The favourites: a chip in the library, the starred prayer under it, and the way to the saved sentences.
  await page.getByRole('link', { name: 'Back', exact: true }).click()
  await page.getByRole('searchbox', { name: 'Search' }).fill('')
  // The cleared search reaches the address first: a chip pressed in the same instant would keep the old query.
  await expect(page).toHaveURL(/#\/library$/)
  // The emptied, focused box offers the recent searches above the chips: the layout settles before a chip is pressed.
  await expect(page.getByRole('group', { name: 'Recent', exact: true })).toBeVisible()
  const chip = page.getByRole('group', { name: 'Narrow the list' }).getByRole('button', { name: /^Favourites/ })
  await expect(chip).toContainText('1')
  await chip.click()
  await expect(page).toHaveURL(/#\/library\?fav=1$/)
  await expect(page.getByRole('status')).toHaveText('1 text')
  await expect(page.getByRole('link', { name: /^Psalm 23/ })).toBeVisible()
  await page.getByRole('link', { name: /Favourite sentences · 2/ }).click()
  await expect(page).toHaveURL(/#\/library\/sentences$/)
  await expect(page.getByRole('heading', { level: 2, name: /Psalm 23/ })).toBeVisible()

  // Taking a sentence off the list can be undone.
  await page.getByRole('button', { name: 'Remove from favourite sentences' }).first().click()
  await expect(page.getByRole('button', { name: 'Remove from favourite sentences' })).toHaveCount(1)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('button', { name: 'Remove from favourite sentences' })).toHaveCount(2)

  // Chosen in the order tapped — the third sentence first — then set in order in the sheet.
  await page.getByRole('button', { name: third }).click()
  await page.getByRole('button', { name: first }).click()
  await expect(page.getByRole('button', { name: third })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Make a prayer · 2 sentences' }).click()
  const sheet = page.getByRole('dialog', { name: 'Your prayer' })
  await expect(sheet.getByRole('listitem')).toHaveText([startOf(third), startOf(first)])
  await sheet.getByRole('button', { name: 'Move down' }).first().click()
  await expect(sheet.getByRole('listitem')).toHaveText([startOf(first), startOf(third)])
  await sheet.getByRole('button', { name: 'Open in the editor' }).click()

  // The editor opens with the sentences, one per line; the prayer only needs a title.
  await expect(page).toHaveURL(/#\/library\/new$/)
  await expect(page.getByText('A prayer put together from your favourite sentences.')).toBeVisible()
  await page.getByRole('textbox', { name: 'Title' }).fill('My Psalm')
  await page.getByRole('button', { name: 'Save text' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'My Psalm' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Text', exact: true }).getByRole('listitem').locator('p')).toHaveText([first, third])
})
