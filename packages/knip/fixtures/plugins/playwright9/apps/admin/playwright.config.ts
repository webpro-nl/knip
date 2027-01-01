import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: process.env.E2E_DIR ?? 'e2e',
  testMatch: '*.e2e.ts',
});
