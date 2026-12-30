import { defineConfig } from '@playwright/test'

const PORT = 4173

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  timeout: 20_000,
  // Known-bug tests wait this long before failing, so keep it short.
  expect: { timeout: 2_500 },
  use: {
    baseURL: `http://localhost:${PORT}/`,
    viewport: { width: 1300, height: 800 },
    actionTimeout: 5_000,
  },
  // Test the production build, not the dev server.
  webServer: {
    command: `pnpm build && pnpm exec vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/`,
    timeout: 120_000,
    reuseExistingServer: false,
  },
})
