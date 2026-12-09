import type { Plugin } from '../../types/config.ts';

// https://vite-pwa-org.netlify.app/assets-generator/

const title = '@vite-pwa/assets-generator';

const enablers = ['@vite-pwa/assets-generator'];

const entry = ['pwa-assets.config.{js,cjs,mjs,ts,cts,mts}'];

const plugin: Plugin = {
  title,
  enablers,
  entry,
};

export default plugin;
