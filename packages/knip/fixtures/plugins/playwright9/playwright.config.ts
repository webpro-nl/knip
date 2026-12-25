import { defineConfig } from '@playwright/test';

const baseURL = process.env.KNIP_TEST_PLAYWRIGHT_URL;

if (!baseURL) {
  throw new Error('KNIP_TEST_PLAYWRIGHT_URL is required to run browser tests');
}

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  globalSetup: './global-setup.ts',
  reporter: [['list'], ['custom-playwright-reporter', { outputFile: 'report.json' }]],
  use: { baseURL },
});
