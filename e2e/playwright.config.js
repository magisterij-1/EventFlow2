import { defineConfig, devices } from '@playwright/test'

const port = process.env.E2E_PORT || '3100'
const baseURL = `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  // Test.only v CI ne sme neopazno izklopiti ostalih testov.
  forbidOnly: Boolean(process.env.CI),
  // Brez ponovitev, da nezanesljiv test ne ostane prikrit.
  retries: 0,
  reporter: [
    ['list'],
    ['json', { outputFile: 'test-results/results.json' }],
  ],
  use: {
    ...devices['Desktop Chrome'],
    baseURL,
    locale: 'sl-SI',
    timezoneId: 'Europe/Ljubljana',
    video: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node start-server.js',
    url: `${baseURL}/api/events`,
    env: { E2E_PORT: port },
    // Že zagnan strežnik bi lahko uporabljal drugo bazo ali staro kodo.
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
