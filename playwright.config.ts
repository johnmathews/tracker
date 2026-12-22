import { createHash } from 'node:crypto'
import { defineConfig, devices } from '@playwright/test'

/**
 * This checkout's own port, 20000 to 29999, from its path: two worktrees running the suite at once
 * each test their own code. E2E_PORT sets another, for a second run in the same checkout.
 */
function portFor(checkout: string): number {
  return 20_000 + (createHash('sha256').update(checkout).digest().readUInt32BE() % 10_000)
}

// The browser checks (e2e/): axe, phone width and focus, against a build of the app, which loads
// in a few requests where the dev server takes hundreds, and which an edit made during the run
// can't reload. The `e2e` mode keeps the style guide (/styleguide) in this build (src/main.ts).
// The app's /api is mocked per test (e2e/support.ts), so no API server runs.
const PORT = Number(process.env.E2E_PORT) || portFor(import.meta.dirname)
const OUT = `node_modules/.e2e/${PORT}`

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command:
      `npx vite build --mode e2e --outDir ${OUT} --emptyOutDir --logLevel warn && ` +
      `npx vite preview --outDir ${OUT} --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    // Never another run's server: it may be serving other code. A taken port stops the run.
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
