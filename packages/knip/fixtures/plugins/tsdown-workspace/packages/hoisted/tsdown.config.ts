import { defineConfig } from 'tsdown';

export default defineConfig({
  publint: true,
  attw: { profile: 'esm-only', level: 'error' },
});
