import { defineConfig } from 'tsdown';

export default defineConfig({
  cwd: process.cwd(),
  entry: ['entry-3.ts'],
  onSuccess: 'node scripts/copy-styles.ts',
});
