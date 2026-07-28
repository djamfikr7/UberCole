import { defineConfig } from '@playwright/test';

/**
 * Playwright configuration for UberCole UI end-to-end tests.
 *
 * - Uses the system Chrome installation (`channel: 'chrome'`) so no browser
 *   download is required. If Chrome is unavailable, run
 *   `npx playwright install chromium` and remove the `channel` option.
 * - The simulator web server is auto-started via `npm run test:sim` (port 9474).
 * - The backend on http://localhost:3001 is a PREREQUISITE — start it first
 *   (`npm run dev` in apps/backend). The simulator proxies /api + /health to it.
 */
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: /.*\.spec\.ts/,
  timeout: 120_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:9474',
    channel: 'chrome',
    headless: true,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run test:sim',
    url: 'http://localhost:9474',
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
