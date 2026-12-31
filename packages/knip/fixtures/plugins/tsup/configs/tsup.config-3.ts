import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['entry-3.ts'],
  inject: ['./shims/react.ts'],
  onSuccess: 'node scripts/copy-styles.ts',
});
