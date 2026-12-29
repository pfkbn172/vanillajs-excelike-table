import { defineConfig, devices } from '@playwright/test';

// The specs load the built files from dist/ (run `npm run build` first) without a web server.
// BROWSERS=chromium,firefox,webkit runs more than one browser.
const DEVICES = { chromium: 'Desktop Chrome', firefox: 'Desktop Firefox', webkit: 'Desktop Safari' };
const browsers = (process.env.BROWSERS || 'chromium').split(',');

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: Number(process.env.WORKERS) || 4,
  timeout: 20_000,
  expect: { timeout: 1500 },
  reporter: process.env.CI ? 'github' : 'list',
  use: { actionTimeout: 2000, trace: 'off' },
  projects: browsers.map((name) => ({ name, use: { ...devices[DEVICES[name]] } })),
});
