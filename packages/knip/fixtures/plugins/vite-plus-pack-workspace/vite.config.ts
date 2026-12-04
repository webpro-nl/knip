import { defineConfig } from 'vite-plus';

export default defineConfig({
  pack: [
    {
      entry: 'src/dispatch.ts',
    },
    {
      cwd: 'packages/worker',
      entry: 'src/worker.ts',
      deps: {
        neverBundle: ['picocolors'],
      },
    },
  ],
});
