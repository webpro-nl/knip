import path from 'node:path';
import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['entry-3.ts', path.resolve(__dirname, '../entry-12.ts')],
  inject: ['./shims/react.ts', path.resolve(__dirname, '..', 'shims/dirname.ts')],
  onSuccess: 'node scripts/copy-styles.ts',
});
