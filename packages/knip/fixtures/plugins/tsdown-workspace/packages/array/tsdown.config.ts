import { defineConfig } from 'tsdown';

export default defineConfig([
  { format: 'esm', publint: { strict: true } },
  { format: 'cjs', attw: { enabled: 'ci-only', profile: 'node16' } },
]);
