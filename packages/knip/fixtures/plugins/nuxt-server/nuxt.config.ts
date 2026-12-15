import { fileURLToPath } from 'node:url';

export default defineNuxtConfig({
  serverDir: fileURLToPath(new URL('./backend', import.meta.url)),
  serverHandlers: [{ route: '/ping', handler: '#server/handlers/ping.ts' }],
});
