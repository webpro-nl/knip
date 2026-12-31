import { defineConfig } from '@rslib/core';

export default defineConfig({
  lib: [{ format: 'cjs', source: { entry: { node: './src/node.ts' } } }],
});
