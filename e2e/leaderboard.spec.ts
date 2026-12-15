import { expect, test, type Page } from '@playwright/test'
import { finishOnboarding } from './fakeSpeech.ts'

/** Today as the app counts it, in the browser's own time zone: local time, the day starting at 03:00 (`dayStartHour`). */
const todayKey = (page: Page) =>
  page.evaluate(() => {
    const shifted = new Date(Date.now() - 3 * 60 * 60 * 1000)
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${shifted.getFullYear()}-${pad(shifted.getMonth() + 1)}-${pad(shifted.getDate())}`
  })

/** A friend's card, as a challenge link carries it (base64url JSON). */
async function friendCode(page: Page, name: string, points: number): Promise<string> {
  const day = await todayKey(page)
  const card = { v: 1, id: 'friend01', name, character: 'david', at: Date.now(), streak: 3, day: { k: day, p: points }, week: { k: '2020-01-06', p: 1 }, month: { k: day.slice(0, 7), p: points } }
  return Buffer.from(JSON.stringify(card)).toString('base64url')
}

test('a friend’s card from a link joins the leaderboard', async ({ page }) => {
  await finishOnboarding(page)
  await page.goto(`./#/friend?c=${await friendCode(page, 'Dawid', 420)}`)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Dawid')
  await page.getByRole('button', { name: /Dodaj do mojej tablicy|Add to my leaderboard/ }).click()
  await expect(page).toHaveURL(/#\/progress$/)
  const board = page.getByRole('region', { name: /Tablica punktów|Leaderboard/ })
  await board.getByText(/^(Dzień|Day)$/).click()
  await expect(board.getByRole('listitem').filter({ hasText: 'Dawid' }).getByText(/420/)).toBeVisible()
  await board.getByRole('button', { name: /Usuń: Dawid|Remove Dawid/ }).click()
  await expect(board.getByText('Dawid')).toHaveCount(0)
})

test('a malformed friend link is refused, even before onboarding', async ({ page }) => {
  await page.goto('./#/friend?c=not-a-card')
  await expect(page.getByText(/nie zawiera poprawnej karty|doesn't hold a valid card/)).toBeVisible()
})
