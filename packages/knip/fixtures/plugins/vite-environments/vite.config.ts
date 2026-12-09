import { defineConfig } from 'vite';

export default defineConfig({
  environments: {
    rsc: {
      build: {
        rolldownOptions: {
          input: { index: './src/entry.rsc.ts' },
        },
      },
    },
    ssr: {
      build: {
        rollupOptions: {
          input: './server/app.ts',
        },
      },
    },
  },
});
