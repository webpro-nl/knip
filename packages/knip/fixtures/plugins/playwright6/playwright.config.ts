import { defineConfig } from '@playwright/test';

if (!process.env.KNIP_TEST_PLAYWRIGHT_TEST_URL) throw new Error('TEST_URL is required to run browser tests');

export default defineConfig({
  testDir: './tests',
  testMatch: '*.e2e.ts',
  globalSetup: './global-setup.ts',
  globalTeardown: './global-teardown.ts',
  webServer: { command: 'node server.ts', cwd: 'tests' },
  expect: { toHaveScreenshot: { stylePath: './screenshot.css' } },
  projects: [
    { name: 'all' },
    {
      name: 'auth',
      testMatch: 'login.e2e.ts',
      webServer: { command: 'node server.ts', cwd: 'tests/auth' },
      expect: { toHaveScreenshot: { stylePath: ['./print.css'] } },
    },
  ],
  reporter: [['html', { open: 'never' }]],
  use: {
    baseURL: process.env.KNIP_TEST_PLAYWRIGHT_TEST_URL,
  },
});
