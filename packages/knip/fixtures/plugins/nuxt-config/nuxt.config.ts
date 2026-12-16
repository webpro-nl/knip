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
});
