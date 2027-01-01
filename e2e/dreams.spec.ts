import { expect, test, type Page } from '@playwright/test'
import { finishOnboarding, installFakeSpeech } from './fakeSpeech.ts'

/** A large picture as a phone takes it, drawn in the page (no fixture file). */
async function bigPicture(page: Page, name: string, colour: string) {
  const base64 = await page.evaluate((fill) => {
    const canvas = document.createElement('canvas')
    canvas.width = 2400
    canvas.height = 1800
    const context = canvas.getContext('2d')!
    context.fillStyle = fill
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.fillStyle = '#fff'
    context.fillRect(200, 200, 600, 400)
    return canvas.toDataURL('image/png').split(',')[1]!
  }, colour)
  return { name, mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') }
}

const kept = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ type: string; width: number; height: number; length: number }[]>((resolve, reject) => {
        const open = indexedDB.open('teleo')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const all = open.result.transaction('intentionPhotos').objectStore('intentionPhotos').getAll()
          all.onsuccess = () => {
            open.result.close()
            resolve((all.result as { data: string; width: number; height: number; order: number }[]).sort((a, b) => a.order - b.order).map(({ data, width, height }) => ({ type: data.slice(5, data.indexOf(';')), width, height, length: data.length })))
          }
        }
      }),
  )

test('the dream gallery: an intention with line breaks and photographs, made smaller, prayed for in an experiment', async ({ page }) => {
  test.setTimeout(180_000)
  await page.clock.install()
  await installFakeSpeech(page, { live: true, wordDelayMs: 5 })
  await finishOnboarding(page)

  // An own prayer for the experiment.
  await page.goto('./#/library/new')
  await page.getByLabel(/^(Tytuł|Title)$/).fill('My psalm')
  await page.locator('textarea').first().fill('Have mercy on me, O God.')
  await page.getByRole('button', { name: /^(Zapisz|Save)/ }).click()
  // The prayer's own page, settled: the editor's navigation is over.
  await expect(page.getByRole('link', { name: /Zacznij eksperyment z tą modlitwą|Begin an experiment with this prayer/ })).toBeVisible()
  await page.waitForURL(/#\/library\/[^/]+$/)

  // The gallery is reached from the library and starts empty.
  await page.goto('./#/library')
  await page.getByRole('link', { name: /^(Galeria marzeń|Dream gallery)$/ }).click()
  await page.getByRole('link', { name: /Nowa intencja|New intention/ }).click()

  await page.getByLabel(/^(Nazwa|Name)/).fill('A home of our own')
  await page.getByTestId('dream-body').fill('With a garden.\n\n- light in every room\n- a table for twelve')
  await page.getByTestId('dream-file').setInputFiles([await bigPicture(page, 'house.png', '#2a5d8f'), await bigPicture(page, 'garden.png', '#3f7d3a')])
  await expect(page.getByTestId('dream-photos').locator('img')).toHaveCount(2, { timeout: 30_000 })
  await page.getByRole('button', { name: /Zapisz intencję|Save the intention/ }).click()

  // Its page: the words with their line breaks, both photographs.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('A home of our own')
  const words = page.getByText(/light in every room/)
  await expect(words).toHaveCSS('white-space', 'pre-wrap')
  await expect(page.getByTestId('photo-strip').locator('img')).toHaveCount(2)

  // The photographs were optimised before they were kept: 2400 px became 1280 px, a PNG a WebP or JPEG.
  const photos = await kept(page)
  expect(photos).toHaveLength(2)
  for (const photo of photos) {
    expect(photo.type).toMatch(/^image\/(webp|jpeg)$/)
    expect([photo.width, photo.height]).toEqual([1280, 960])
    expect(photo.length).toBeLessThan(400_000)
  }

  // A photograph opens whole and the next one follows.
  await page.getByRole('button', { name: /Otwórz zdjęcie 1 z 2|Open photograph 1 of 2/ }).click()
  const lightbox = page.getByTestId('photo-lightbox')
  await expect(lightbox).toBeVisible()
  await lightbox.getByRole('button', { name: /Następne zdjęcie|Next photograph/ }).click()
  await expect(lightbox.getByRole('img')).toHaveAccessibleName(/2 (z|of) 2/)
  await page.keyboard.press('Escape')
  await expect(lightbox).toBeHidden()

  // From the intention into an experiment.
  await page.getByRole('link', { name: /Zacznij eksperyment z tą intencją|Begin an experiment with this intention/ }).click()
  await expect(page.getByTestId('experiment-intention')).toContainText('A home of our own')
  await page.getByRole('button', { name: /Wybierz modlitwę|Choose a prayer|Pick a prayer/ }).click()
  await page.getByRole('dialog').getByText('My psalm').click()
  await page.getByRole('button', { name: /^7 (dni|days)$/ }).click()
  await page.getByRole('button', { name: /^(Zacznij|Begin)$/ }).click()

  // The experiment shows the intention whole.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('My psalm')
  await expect(page.getByTestId('intention-view')).toContainText('a table for twelve')
  await page.getByRole('button', { name: /Módl się dziś|Pray today/ }).click()

  await expect(page.getByTestId('segment-text')).toBeVisible()
  await page.getByRole('button', { name: /^(Mów|Speak)$/ }).click()
  await page.getByRole('button', { name: /Rozumiem – dalej|I understand — continue/ }).click()

  // The closing moment: the name, the words to scroll through and the photographs.
  const moment = page.getByTestId('own-words')
  await expect(moment).toBeVisible({ timeout: 60_000 })
  await expect(moment).toContainText(/a home of our own/i)
  await expect(moment.getByTestId('intention-view')).toContainText('a table for twelve')
  await expect(moment.getByTestId('photo-strip').locator('img')).toHaveCount(2)
  await page.clock.fastForward(30_000)
  await page.getByRole('button', { name: /^(Wykonało się\. Teleo\. AMEN|It is done\. Teleo\. AMEN)$/ }).click()
  await page.waitForURL(/summary$/, { timeout: 90_000 })

  // Answered: the gallery says so, and a removed photograph is gone.
  await page.goto('./#/dreams')
  await page.getByTestId('dream-gallery').getByRole('link', { name: /A home of our own/ }).click()
  await page.getByRole('button', { name: /Została wysłuchana|It was answered/ }).click()
  await expect(page.getByTestId('dream-answered')).toBeVisible()
  await page.getByRole('link', { name: /^(Zmień|Change)$/ }).click()
  await page.getByRole('button', { name: /Usuń zdjęcie 1|Remove photograph 1/ }).click()
  await page.getByRole('button', { name: /Zapisz intencję|Save the intention/ }).click()
  await expect(page.getByTestId('photo-strip').locator('img')).toHaveCount(1)
  expect(await kept(page)).toHaveLength(1)
  await page.goto('./#/dreams')
  await expect(page.getByTestId('dream-gallery')).toContainText(/Wysłuchana|Answered/)
})
