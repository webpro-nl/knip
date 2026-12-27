import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['entry-3.ts'],
  onSuccess: 'node scripts/copy-styles.ts',
});
