import { defineConfig } from 'vite';

export default defineConfig({
  root: 'app',
  input: './src/entry.browser.ts',
  resolve: {
    external: ['pg'],
  },
  environments: {
    rsc: {
      build: {
        rolldownOptions: {
          input: { index: './src/entry.rsc.ts' },
        },
      },
    },
    ssr: {
      resolve: {
        dedupe: ['react'],
        external: ['sharp'],
      },
      optimizeDeps: {
        include: ['lodash-es'],
      },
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
