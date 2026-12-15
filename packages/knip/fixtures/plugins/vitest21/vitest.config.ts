import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    root: 'tests',
    benchmark: { include: ['*.benchmark.ts'] },
    typecheck: { include: ['*.check.ts'] },
  },
});
