import type { Plugin } from '../../types/config.ts';
import { resolveFromAST } from './resolveFromAST.ts';

// https://laravel.com/docs/vite

const title = 'laravel-vite-plugin';

const enablers = ['laravel-vite-plugin'];

const config = ['vite.config.{js,mjs,ts,cjs,mts,cts}'];

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveFromAST,
};

export default plugin;
