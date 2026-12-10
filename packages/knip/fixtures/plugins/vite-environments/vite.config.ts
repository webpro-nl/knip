import { defineConfig } from 'vite';

export default defineConfig({
  root: 'app',
  input: './src/entry.browser.ts',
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
    edge: {
      input: { handler: './edge/handler.ts' },
      build: {
        rolldownOptions: {
          output: { entryFileNames: '[name].js' },
        },
        rollupOptions: {
          input: './edge/legacy.ts',
        },
      },
    },
  },
});
