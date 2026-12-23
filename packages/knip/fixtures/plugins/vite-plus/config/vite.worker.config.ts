import { defineConfig } from 'vite-plus';

export default defineConfig(({ mode }) => ({
  build: mode === 'worker' ? { lib: { entry: 'src/worker.ts' } } : {},
}));
