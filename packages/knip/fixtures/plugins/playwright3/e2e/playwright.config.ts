import { resolve } from 'node:path';
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  globalSetup: ['playwright/setup', '@redhat-cloud-services/playwright-test-auth/global-setup'],
  globalTeardown: [
    resolve(import.meta.dirname, 'support/global-teardown.ts'),
    '@hooks/teardown.js',
    'playwright-checkpoint/teardown',
  ],
  expect: { toHaveScreenshot: { stylePath: './support/screenshot.css' } },
  projects: [
    {
      name: 'api',
      testDir: resolve(import.meta.dirname, 'api'),
      webServer: { command: 'bun api.ts', cwd: '../server' },
    },
    {
      name: 'shop',
      testMatch: ['**/tests/cart/*.e2e.ts', 'e2e/tests/orders.e2e.ts'],
      expect: { toHaveScreenshot: { stylePath: ['./support/print.css'] } },
    },
  ],
  webServer: [
    { command: 'bun start.ts', cwd: '../server' },
    { command: 'NODE_ENV=test node "mock-api.ts" > mock-api.log && "./launch.mjs"' },
  ],
});
