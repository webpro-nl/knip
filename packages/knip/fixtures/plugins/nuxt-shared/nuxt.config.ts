import { fileURLToPath } from 'node:url';

export default defineNuxtConfig({
  dir: {
    shared: 'shared-custom',
  },
  serverDir: fileURLToPath(new URL('./server', import.meta.url)),
  serverHandlers: [{ route: '/health', handler: '#server/handlers/health.ts' }],
});
