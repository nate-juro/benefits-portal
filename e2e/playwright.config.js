'use strict';

const path = require('node:path');
const { defineConfig, devices } = require('@playwright/test');

const PORT = 3100;

module.exports = defineConfig({
  testDir: './tests',
  workers: 1, // tests share one seeded database
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
  webServer: {
    // Uses its own database, so your demo data is never touched.
    command: 'npm run build && npm run db:reset -- --yes && npm start',
    cwd: path.resolve(__dirname, '..'),
    url: `http://localhost:${PORT}/api/health`,
    timeout: 120_000,
    reuseExistingServer: false,
    env: {
      PORT: String(PORT),
      POSTGRES_DB: 'benefits_e2e',
      // Fixed values for a throwaway test database. They protect nothing real.
      DEMO_PASSWORD: 'e2e only demo password',
      FIELD_ENCRYPTION_KEY: '33'.repeat(32),
      AUDIT_HMAC_KEY: '44'.repeat(32),
      AI_PROVIDER: 'mock',
    },
  },
});
