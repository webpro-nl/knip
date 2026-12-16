import type { Plugin } from '../../types/config.ts';
import { config as viteConfig } from '../vite/index.ts';
import { resolveFromAST } from './resolveFromAST.ts';

// https://svelte.dev/docs/kit

const title = 'SvelteKit';

const enablers = ['@sveltejs/kit'];

const config = ['svelte.config.js', ...viteConfig];

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveFromAST,
};

export default plugin;
