import { bindings, defineConfig, defineWorker } from 'cf/config';
import * as entrypoint from './src/worker.ts' with { type: 'cf-worker' };

export const admin = defineWorker({
  name: 'admin',
  entrypoint: './admin/main.ts',
  compatibilityDate: '2026-12-01',
});

export default defineConfig(({ mode }) => {
  if (mode === 'staging') {
    return {
      worker: {
        name: 'app-staging',
        entrypoint,
        compatibilityDate: '2026-12-01',
        bindings: {
          ADMIN: bindings.worker({ worker: 'admin', entrypoint: 'AdminEntrypoint' }),
        },
      },
    };
  }

  return {
    worker: {
      name: 'app',
      entrypoint: './server/entry.ts',
      compatibilityDate: '2026-12-01',
    },
  };
});
