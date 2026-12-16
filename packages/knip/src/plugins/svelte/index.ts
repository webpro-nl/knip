import type { Plugin, RegisterCompilers } from '../../types/config.ts';
import { config as viteConfig } from '../vite/index.ts';
import compiler from './compiler.ts';

// https://svelte.dev/docs

const title = 'Svelte';

const enablers = ['svelte'];

const entry = ['svelte.config.js', ...viteConfig];

const registerCompilers: RegisterCompilers = ({ registerCompiler, hasDependency }) => {
  if (hasDependency('svelte')) registerCompiler({ extension: '.svelte', compiler });
};

const plugin: Plugin = {
  title,
  enablers,
  entry,
  registerCompilers,
};

export default plugin;
