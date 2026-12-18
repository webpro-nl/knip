import { bindings, defineConfig } from 'cf/config';
import * as entrypoint from './src/worker.ts' with { type: 'cf-worker' };

export default defineConfig({
  worker: {
    name: 'app',
    entrypoint,
    compatibilityDate: '2026-12-01',
    bindings: {
      ADMIN: bindings.worker({ worker: 'admin', entrypoint: 'AdminEntrypoint' }),
    },
  },
});
