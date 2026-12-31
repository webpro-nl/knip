import path from 'node:path';
import { defineConfig } from '@rslib/core';

export default defineConfig({
  lib: [
    {
      format: 'cjs',
      source: { entry: { node: './src/node.ts', parser: path.join(__dirname, '..', 'src', 'parser.ts') } },
    },
  ],
});
