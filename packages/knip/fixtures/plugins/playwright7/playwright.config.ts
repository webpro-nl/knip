import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.e2e.ts',
  projects: [
    { name: 'auth', testDir: './tests/auth' },
    { name: 'setup', testDir: './tests/setup', testMatch: /session\.e2e\.ts/ },
  ],
});
