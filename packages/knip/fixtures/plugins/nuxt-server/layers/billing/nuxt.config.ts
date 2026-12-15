export default defineNuxtConfig({
  serverDir: 'backend',
  serverHandlers: [{ route: '/billing', handler: '#server/handlers/billing.ts' }],
});
