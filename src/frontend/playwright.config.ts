import { defineConfig, devices } from '@playwright/test';

const BASE_URL = 'http://localhost:5173';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: process.env.CI !== undefined,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: BASE_URL,
    locale: 'vi-VN',
  },
  // One project per size class: LAY-01, TST-01, TST-05.
  projects: [
    { name: 'mobile-360', use: { viewport: { width: 360, height: 740 } } },
    { name: 'tablet-768', use: { viewport: { width: 768, height: 1024 } } },
    { name: 'desktop-1280', use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: 'npm run dev',
    url: BASE_URL,
    // Port 9 has no listener, so the tests see a stopped backend (AT-009) even when the local API is running.
    // A running dev server would proxy to the real API instead, so it is never reused.
    reuseExistingServer: false,
    env: { API_PROXY_TARGET: 'http://127.0.0.1:9' },
  },
});
