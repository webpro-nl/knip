import { defineConfig } from '@rslib/core';

export default defineConfig({
  lib: [{ format: 'iife', source: { entry: { web: './src/web.ts' } } }],
});
