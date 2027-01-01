import { defineConfig } from '@playwright/experimental-ct-react';

export default defineConfig({
  testDir: process.env.CT_DIR ?? 'components',
  testMatch: '*.ct.ts',
});
