export default defineNuxtConfig({
  extends: ['~~/some-layer', 'a-nuxt-theme'],
  modules: ['a-module', '~~/local-module'],
  dir: {
    plugins: 'my-plugins',
  },
  plugins: ['my-plugins/custom/deep', { src: '~/my-plugins/custom/client.js', mode: 'client' }],
  css: ['animate.css/animate.min.css', '@fontsource/roboto/400.css'],
  components: ['~/components', '~/other-components'],
  serverHandlers: [
    { route: '/health', handler: '#server/handlers/health.ts' },
    { route: '/legacy', handler: '~~/handlers/legacy.ts' },
  ],
  imports: {
    dirs: ['custom-utils'],
  },
  $production: {
    modules: ['a-production-module'],
  },
  $development: {
    modules: ['a-development-module'],
  },
  $test: {
    modules: ['a-test-module'],
    plugins: ['~/my-plugins/e2e/seed.ts'],
    serverHandlers: [{ route: '/seed', handler: '~~/handlers/seed.ts' }],
  },
  $env: {
    staging: { modules: ['a-staging-module'] },
    development: { modules: ['a-devtools-module'] },
    test: { modules: ['an-e2e-module'] },
  },
});
