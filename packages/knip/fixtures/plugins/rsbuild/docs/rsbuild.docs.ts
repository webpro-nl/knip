import { defineConfig } from '@rsbuild/core';

export default defineConfig({
  root: import.meta.dirname,
  source: {
    entry: { docs: './src/docs.ts' },
  },
});
