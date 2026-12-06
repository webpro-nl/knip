import { fileURLToPath } from 'node:url';
import { defineConfig } from 'wxt';

export default defineConfig({
  publicDir: 'static',
  srcDir: 'src',
  entrypointsDir: fileURLToPath(new URL('./entrypoints', import.meta.url)),
  modules: ['@wxt-dev/module-react', 'wxt-module-console-forward'],
});
