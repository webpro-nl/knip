import { defineConfig } from '@playwright/test';

if (!process.env.KNIP_TEST_PLAYWRIGHT_TEST_URL) throw new Error('TEST_URL is required to run browser tests');

export default defineConfig({
  testDir: './tests',
  testMatch: '*.e2e.ts',
  reporter: [['html', { open: 'never' }]],
  use: {
    baseURL: process.env.KNIP_TEST_PLAYWRIGHT_TEST_URL,
  },
});
