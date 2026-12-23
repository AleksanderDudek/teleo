import { defineConfig, devices } from '@playwright/test'

const PORT = 4173

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  // Every test starts by waiting for the library written in the background (~17,000 sentences, DECISIONS #126, #143):
  // at least ~9 s (a 2 s wait, then 47 chunks with pauses between them), longer in Firefox and under parallel load.
  timeout: 60_000,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/teleo/`,
    trace: 'on-first-retry',
    // The first start's language follows the country, read from the time zone (DECISIONS #168): every machine runs
    // the tests in the same neutral zone (CI's), so the locale alone decides; tests of the country set their own.
    timezoneId: 'UTC',
  },
  projects: [
    { name: 'mobile-pl', use: { ...devices['Pixel 7'], locale: 'pl-PL' } },
    { name: 'desktop-en', use: { ...devices['Desktop Chrome'], locale: 'en-US' } },
    // Safari's engine (iOS/macOS) and Firefox: app logic, layout and storage — speech is faked.
    { name: 'iphone-webkit', use: { ...devices['iPhone 15'], locale: 'pl-PL' } },
    { name: 'desktop-firefox', use: { ...devices['Desktop Firefox'], locale: 'en-US' } },
  ],
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/teleo/`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    // Shows the Drive backup (DECISIONS #172); Google itself is faked in the tests.
    env: { VITE_GOOGLE_CLIENT_ID: 'e2e.apps.googleusercontent.com' },
  },
})
