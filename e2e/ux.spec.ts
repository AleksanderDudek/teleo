import { expect, test, type Page } from '@playwright/test'
import { finishOnboarding, installFakeSpeech } from './fakeSpeech.ts'

/* The UX laws pass (DECISIONS #161): one lit button, things in their place, recognition over recall, real signals. */

test.use({ locale: 'en-US' })

/** `a` comes before `b` in the page. */
const before = (page: Page, a: string, b: string) =>
  page.evaluate(
    ([first, second]) => {
      const one = document.querySelector(first!)
      const two = document.querySelector(second!)
      return !!one && !!two && (one.compareDocumentPosition(two) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
    },
    [a, b],
  )

test('Today does not list the session Start already starts, and shows friends whose cards came through links', async ({ page }) => {
  await installFakeSpeech(page)
  await finishOnboarding(page)
  // A fresh install: Start runs the pinned morning set, so it is not offered a second time under Pinned sessions.
  await expect(page.getByText('Morning affirmations · 10 sentences')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Pinned sessions' })).toHaveCount(0)
  await expect(page.getByText('With friends this week')).toHaveCount(0)

  // A friend's card for this week (as the /friend link would store it): the card appears, you among the rows.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const now = new Date()
        const monday = new Date(now)
        monday.setDate(now.getDate() - ((now.getDay() + 6) % 7))
        const pad = (n: number) => String(n).padStart(2, '0')
        const week = `${monday.getFullYear()}-${pad(monday.getMonth() + 1)}-${pad(monday.getDate())}`
        const open = indexedDB.open('teleo')
        open.onsuccess = () => {
          const tx = open.result.transaction('friends', 'readwrite')
          tx.objectStore('friends').put({
            v: 1,
            id: 'friendux1',
            name: 'Maria',
            character: 'maria',
            at: Date.now(),
            streak: 3,
            day: { k: week, p: 10 },
            week: { k: week, p: 120 },
            month: { k: week.slice(0, 7), p: 300 },
            receivedAt: Date.now(),
          })
          tx.oncomplete = () => {
            open.result.close()
            resolve()
          }
          tx.onerror = () => reject(tx.error)
        }
      }),
  )
  // Written past Dexie, so the open page does not hear of it: load Today again.
  await page.reload()
  const friends = page.getByRole('region', { name: 'With friends this week' })
  await expect(friends.getByRole('listitem').filter({ hasText: 'Maria' })).toContainText('120 pts')
  await expect(friends.getByRole('listitem').filter({ hasText: 'you' })).toBeVisible()
  await friends.getByRole('link', { name: 'Leaderboard' }).click()
  await expect(page).toHaveURL(/#\/progress\?section=leaderboard$/)
  await expect(page.locator('#leaderboard')).toBeInViewport()
})

test('a text page has one wide Say it now, alike tiles under it, and its progress before other prayers', async ({ page }) => {
  await installFakeSpeech(page)
  await finishOnboarding(page)
  await page.getByRole('navigation').getByRole('link', { name: 'Library' }).click()
  await page.getByRole('link', { name: /^Glory Be(?! \()/ }).first().click()
  await expect(page.getByRole('button', { name: 'Say it now' })).toBeVisible()
  for (const name of ['From memory', 'Daily task', 'Share', 'More']) await expect(page.getByRole('main').getByRole(name === 'Daily task' ? 'link' : 'button', { name, exact: true })).toBeVisible()
  await expect(page.getByText('Your progress with this text')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'More for this need' })).toBeVisible()
  // This text's own progress and history come before the way on to other prayers.
  expect(await before(page, '#segments-heading', 'a[href*="progress/history?text="]')).toBe(true)
  expect(await before(page, 'a[href*="progress/history?text="]', '#related-heading')).toBe(true)
})

test('the library remembers searches on this device and offers them in an empty box', async ({ page }) => {
  await installFakeSpeech(page)
  await finishOnboarding(page)
  await page.getByRole('navigation').getByRole('link', { name: 'Library' }).click()
  const box = page.getByRole('searchbox', { name: 'Search' })
  await box.fill('debt')
  await box.press('Enter')
  await expect(page.getByRole('status')).toHaveText(/^\d+ texts?$/)
  await box.fill('')
  await box.focus()
  const recent = page.getByRole('group', { name: 'Recent' })
  await expect(recent.getByRole('button', { name: 'debt' })).toBeVisible()
  await recent.getByRole('button', { name: 'debt' }).click()
  await expect(box).toHaveValue('debt')
  await expect(page).toHaveURL(/q=debt/)

  // Clear forgets them.
  await box.fill('')
  await box.focus()
  await page.getByRole('group', { name: 'Recent' }).getByRole('button', { name: 'Clear' }).click()
  await expect(page.getByRole('group', { name: 'Recent' })).toHaveCount(0)
})

test('Settings opens with a map of its sections; the speech engine waits folded', async ({ page }) => {
  await installFakeSpeech(page)
  await finishOnboarding(page)
  await page.getByRole('navigation').getByRole('link', { name: 'Settings' }).click()
  const map = page.getByRole('navigation', { name: 'Sections on this page' })
  await map.getByRole('button', { name: 'Speech', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Speech', exact: true })).toBeInViewport()
  const engine = page.locator('#engine')
  await expect(engine).not.toHaveAttribute('open')
  await expect(engine).toContainText('Recognition engine')
  await engine.getByText('Recognition engine').click()
  await expect(engine.getByRole('group', { name: 'Speech engine' })).toBeVisible()
})

test('the summary puts what was unlocked right after the numbers and says what is left of the goal', async ({ page }) => {
  test.setTimeout(120_000)
  await installFakeSpeech(page, { live: true, wordDelayMs: 10 })
  await finishOnboarding(page)
  await page.getByRole('navigation').getByRole('link', { name: 'Library' }).click()
  await page.getByRole('link', { name: /^Glory Be(?! \()/ }).first().click()
  await page.getByRole('button', { name: 'Say it now' }).click()
  await page.getByRole('button', { name: 'Speak' }).click()
  await page.getByRole('button', { name: /I understand/ }).click()
  await page.waitForURL(/summary$/, { timeout: 90_000 })
  await expect(page.getByText('8 more sentences to today’s goal')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'New achievements' })).toBeVisible()
  expect(await before(page, '#new-achievements-title', '#review-title')).toBe(true)
})
