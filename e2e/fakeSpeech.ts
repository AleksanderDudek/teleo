import { expect, type Page } from '@playwright/test'

/**
 * Installs a scriptable `SpeechRecognition` before the app loads.
 * - echo mode (default): each utterance "says" the sentence currently on screen
 *   (`[data-testid="segment-text"]`, its `data-source`).
 * - live mode: words are streamed one by one as interim results inside ONE
 *   continuous recognition, then finalised.
 * `window.__fakeSpeech.queue` (array) overrides the next utterances in order.
 */
export async function installFakeSpeech(page: Page, options: { live?: boolean; wordDelayMs?: number } = {}) {
  await page.addInitScript(({ live, wordDelayMs }) => {
    type Handler = ((event?: unknown) => void) | null
    const state = { queue: [] as string[], started: 0, live, wordDelayMs }
    ;(window as unknown as { __fakeSpeech: typeof state }).__fakeSpeech = state

    // The sentence itself, not what the stage shows over it (a coloured verdict, masked words in memory mode).
    const onScreen = () => {
      const stage = document.querySelector('[data-testid="segment-text"]')
      return (stage?.getAttribute('data-source') ?? stage?.textContent ?? '').trim()
    }
    const currentSentence = () => state.queue.shift() ?? onScreen()

    const resultList = (texts: Array<{ text: string; final: boolean }>) => {
      const list = texts.map(({ text, final }) => Object.assign([{ transcript: text, confidence: 0.9 }], { isFinal: final }))
      return Object.assign(list, { item: (i: number) => list[i] })
    }

    class FakeSpeechRecognition {
      lang = ''
      continuous = false
      interimResults = false
      maxAlternatives = 1
      onstart: Handler = null
      onresult: Handler = null
      onerror: Handler = null
      onend: Handler = null
      private running = false

      start() {
        this.running = true
        state.started++
        setTimeout(() => {
          this.onstart?.()
          if (state.live) this.streamLive()
          else this.speakOnce()
        }, 30)
      }

      private speakOnce() {
        setTimeout(() => {
          if (!this.running) return
          const text = currentSentence()
          this.onresult?.({ resultIndex: 0, results: resultList([{ text, final: true }]) })
          // Browsers end a recognition shortly after the speaker stops.
          setTimeout(() => this.finish(), 60)
        }, 120)
      }

      private async streamLive() {
        const finals: string[] = []
        let spokenFor = ''
        while (this.running) {
          const sentence = currentSentence()
          if (!sentence || sentence === spokenFor) {
            await new Promise((r) => setTimeout(r, 80))
            continue
          }
          spokenFor = sentence
          const words = sentence.split(/\s+/)
          for (let i = 1; i <= words.length && this.running; i++) {
            const interim = words.slice(0, i).join(' ')
            this.onresult?.({ resultIndex: finals.length, results: resultList([...finals.map((text) => ({ text, final: true })), { text: interim, final: false }]) })
            await new Promise((r) => setTimeout(r, state.wordDelayMs ?? 40))
          }
          finals.push(sentence)
          this.onresult?.({ resultIndex: finals.length - 1, results: resultList(finals.map((text) => ({ text, final: true }))) })
          await new Promise((r) => setTimeout(r, 150))
        }
      }

      private finish() {
        if (!this.running) return
        this.running = false
        this.onend?.()
      }

      stop() {
        const wasRunning = this.running
        this.running = false
        setTimeout(() => wasRunning && this.onend?.(), 20)
        if (!wasRunning) setTimeout(() => this.onend?.(), 20)
      }

      abort() {
        this.stop()
      }
    }
    Object.assign(window, { SpeechRecognition: FakeSpeechRecognition, webkitSpeechRecognition: FakeSpeechRecognition })
  }, { live: options.live ?? false, wordDelayMs: options.wordDelayMs ?? 40 })
}

/**
 * Completes the onboarding (skips everything). The achievement pop-ups (DECISIONS #167) are switched off unless asked
 * for: they pause the microphone and cover the screen, and tests about something else should not wait them out.
 */
export async function finishOnboarding(page: Page, options: { keepInstallOffer?: boolean; celebrations?: boolean } = {}) {
  await page.goto('./')
  await page.getByRole('button', { name: /Zaczynamy|Get started|Pomiń|Skip/ }).first().click()
  await page.waitForURL(/#\/$/)
  await libraryReady(page)
  await declineTour(page, options)
  if (!options.celebrations) await switchOffCelebrations(page)
}

/** Settings → *Achievement pop-ups* off, stored before the test goes on; back on Today. */
export async function switchOffCelebrations(page: Page) {
  await page.goto('./#/settings')
  const popups = page.getByRole('switch', { name: /^(Okna osiągnięć|Achievement pop-ups)$/ })
  await popups.click()
  await expect(popups).toHaveAttribute('aria-checked', 'false')
  await expect.poll(() => storedApp(page, 'celebrations')).toBe(false)
  await page.goto('./#/')
  await page.waitForURL(/#\/$/)
}

/** One field of the stored `app` settings row. */
export const storedApp = (page: Page, field: string) =>
  page.evaluate(
    (name) =>
      new Promise<unknown>((resolve) => {
        const open = indexedDB.open('teleo')
        open.onsuccess = () => {
          const get = open.result.transaction('settings').objectStore('settings').get('app')
          get.onsuccess = () => {
            resolve((get.result as { value?: Record<string, unknown> } | undefined)?.value?.[name])
            open.result.close()
          }
        }
      }),
    field,
  )

/**
 * After the setup Today invites to the guided tour (DECISIONS #127); tests about something else decline it — and
 * the install offer too (#140), which would otherwise slide over the summary on the phone projects.
 */
export async function declineTour(page: Page, { keepInstallOffer = false }: { keepInstallOffer?: boolean } = {}) {
  await page.getByRole('dialog').getByRole('button', { name: /^(Not now|Nie teraz)$/ }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // Stored before the test goes on: a reload right after would otherwise beat the write and invite again.
  await expect.poll(() => seenTour(page)).toBeGreaterThan(0)
  if (!keepInstallOffer) await setInstallOffer(page, { dismissals: 3, lastDismissedAt: Date.now() })
}

/** Writes `meta.installOffer` straight into the database: the offer reads it from there when it decides. */
export const setInstallOffer = (page: Page, offer: { dismissals: number; lastDismissedAt?: number }) =>
  page.evaluate(
    (installOffer) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('teleo')
        open.onsuccess = () => {
          const tx = open.result.transaction('settings', 'readwrite')
          const store = tx.objectStore('settings')
          const get = store.get('meta')
          get.onsuccess = () => {
            const row = get.result as { key: string; value: Record<string, unknown> }
            store.put({ ...row, value: { ...row.value, installOffer } })
          }
          tx.oncomplete = () => {
            open.result.close()
            resolve()
          }
          tx.onerror = () => reject(tx.error)
        }
      }),
    offer,
  )

/** `meta.installOffer` as stored. */
export const readInstallOffer = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ dismissals: number; lastDismissedAt?: number } | null>((resolve) => {
        const open = indexedDB.open('teleo')
        open.onsuccess = () => {
          const get = open.result.transaction('settings').objectStore('settings').get('meta')
          get.onsuccess = () => {
            resolve((get.result as { value?: { installOffer?: { dismissals: number } } } | undefined)?.value?.installOffer ?? null)
            open.result.close()
          }
        }
      }),
  )

/** The tour version this install has taken or declined, as stored (`meta.tourVersion`). */
export const seenTour = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const open = indexedDB.open('teleo')
        open.onsuccess = () => {
          const get = open.result.transaction('settings').objectStore('settings').get('meta')
          get.onsuccess = () => {
            resolve((get.result as { value?: { tourVersion?: number } } | undefined)?.value?.tourVersion ?? 0)
            open.result.close()
          }
        }
      }),
  )

/**
 * Waits until the prayer library, written in the background after the first start (DECISIONS #126), is in — so a
 * test does not race those writes (lists still growing, transactions queued behind them).
 */
export async function libraryReady(page: Page) {
  await expect(page.locator('html')).toHaveAttribute('data-library', 'ready', { timeout: 45_000 })
}

/** Closes the daily-goal fanfare (DECISIONS #159); it opens when a session crosses the goal — 10 sentences by default. */
export async function closeFanfare(page: Page) {
  await page.getByRole('button', { name: /^(Amen, dalej|Amen, onwards)$/ }).click({ timeout: 60_000 })
  await expect(page.getByTestId('goal-fanfare')).toHaveCount(0)
}
