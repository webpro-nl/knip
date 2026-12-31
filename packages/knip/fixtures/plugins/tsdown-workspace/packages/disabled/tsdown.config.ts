import { defineConfig } from 'tsdown';

export default defineConfig({
  publint: false,
  attw: { enabled: false, profile: 'esm-only' },
});
