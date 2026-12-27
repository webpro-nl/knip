import mdx from '@mdx-js/rollup';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig(({ command, mode, isSsrBuild }) => ({
  build: {
    rollupOptions: { input: isSsrBuild && mode === 'production' ? './server/app.ts' : undefined },
  },
  resolve: {
    alias: [
      { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
      { find: /^~icons\//, replacement: 'unplugin-icons/' },
    ],
    dedupe: command === 'build' && mode === 'profile' ? ['shared-state'] : [],
  },
  css: {
    preprocessorOptions: {
      scss: {
        additionalData: '@use "@/styles/theme" as *;\n@use "breakpoints" as *;\n@use "./src/styles/variables" as *;\n',
        loadPaths: ['src/styles/abstracts'],
      },
    },
  },
  optimizeDeps: {
    include: ['linked-package', 'many-components/**/*.vue', 'upstream-esm > nested-commonjs'],
  },
  ssr: {
    external: ['native-renderer', 'transitive-runtime', /^@grpc\//],
  },
  plugins: [
    mdx({ providerImportSource: 'nextra/mdx-components' }),
    react({
      babel: {
        plugins: ['@emotion/babel-plugin'],
        presets: ['@babel/preset-typescript'],
      },
    }),
  ],
}));
