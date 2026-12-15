import type { Plugin } from '../../types/config.ts';
import { resolveFromAST } from './resolveFromAST.ts';

// https://vite-pwa-org.netlify.app

const title = 'vite-plugin-pwa';

const enablers = ['vite-plugin-pwa', '@vite-pwa/nuxt'];

const config = ['vite.config.{js,mjs,ts,cjs,mts,cts}', 'nuxt.config.{js,cjs,mjs,ts,cts,mts}'];

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveFromAST,
};

export default plugin;
