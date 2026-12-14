import { defineConfig, devices } from '@playwright/test';

// E2E_PORT runs the suite beside a dev server already on 4321.
const PORT = Number(process.env['E2E_PORT'] ?? 4321);
const desktop = { viewport: { width: 1440, height: 900 } };
// iPhone-like: 390 x 844, touch, coarse pointer.
const mobile = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
};

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 2 : 0,
  reporter: process.env['CI'] ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
  },
  projects: [
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'], ...desktop } },
    { name: 'chromium-mobile', use: { ...devices['Desktop Chrome'], ...mobile } },
    { name: 'webkit-desktop', use: { ...devices['Desktop Safari'], ...desktop } },
    { name: 'webkit-mobile', use: { ...devices['iPhone 13'], ...mobile } },
  ],
  webServer: {
    // The tests run on a build with test hooks (src/testing/hooks.ts). CI builds it once in the
    // check job and hands it to every E2E job as dist/ (E2E_PREBUILT).
    command: `${process.env['E2E_PREBUILT'] === '1' ? '' : 'TEST_HOOKS=1 npm run build && '}npm run preview -- --port ${PORT} --ignore-lock`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env['CI'],
    timeout: 120_000,
  },
});
