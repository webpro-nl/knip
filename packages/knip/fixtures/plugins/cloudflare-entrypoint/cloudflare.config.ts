import { defineConfig, defineWorker } from 'cf/config';

export const admin = defineWorker({
  name: 'admin',
  entrypoint: './admin/main.ts',
  compatibilityDate: '2026-12-01',
});

export default defineConfig(({ mode }) => ({
  worker: {
    name: mode === 'production' ? 'app' : 'app-dev',
    entrypoint: './server/entry.ts',
    compatibilityDate: '2026-12-01',
  },
}));
