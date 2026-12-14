import { env } from 'node:process'
import { defineConfig } from '@playwright/test'

const {
  E2E_RUN_ID,
  E2E_WEB_URL,
  E2E_API_URL,
  PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
} = env

if (
  !/^evently-e2e-[a-f0-9]{10}$/.test(E2E_RUN_ID ?? '') ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(E2E_WEB_URL ?? '') ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(E2E_API_URL ?? '')
) {
  throw new Error(
    'Start the browser suite with the isolated backend integration runner.',
  )
}

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: E2E_WEB_URL,
    browserName: 'chromium',
    locale: 'en-US',
    timezoneId: 'UTC',
    viewport: { width: 1280, height: 900 },
    launchOptions: { executablePath: PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH },
    screenshot: 'only-on-failure',
  },
})
