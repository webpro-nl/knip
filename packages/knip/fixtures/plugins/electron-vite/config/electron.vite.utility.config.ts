import { defineConfig } from 'electron-vite';

export default defineConfig({
  main: {
    build: {
      lib: { entry: { worker: 'src/main/worker.ts' } },
    },
  },
});
