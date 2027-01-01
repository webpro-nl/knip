import path from 'node:path';
import { defineConfig } from 'rolldown';

export default defineConfig({
  input: { lib: 'src/lib.ts', parser: path.resolve(__dirname, '../src/parser.ts') },
  output: {
    dir: 'dist/lib',
  },
});
