import type { Plugin } from '../../types/config.ts';
import { config } from '../astro/index.ts';
import { resolveFromAST } from './resolveFromAST.ts';

// https://starlight.astro.build/reference/configuration/

const title = 'Starlight';

const enablers = ['@astrojs/starlight'];

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveFromAST,
};

export default plugin;
