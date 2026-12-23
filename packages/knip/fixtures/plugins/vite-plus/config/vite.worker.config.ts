import { defineConfig } from 'vite-plus';

export default defineConfig({
  build: {
    lib: { entry: 'src/worker.ts' },
  },
});
