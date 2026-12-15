import type { Plugin } from '../../types/config.ts';
import { resolveFromAST } from './resolveFromAST.ts';

// https://orval.dev

const title = 'orval';

const enablers = ['orval'];

const config = ['orval.config.{js,mjs,ts,mts}'];

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveFromAST,
};

export default plugin;
