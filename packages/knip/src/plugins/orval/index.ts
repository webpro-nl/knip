import type { Args } from '../../types/args.ts';
import type { Plugin } from '../../types/config.ts';
import { resolveFromAST } from './resolveFromAST.ts';

// https://orval.dev
// https://github.com/orval-labs/orval/blob/v8.54.0/packages/orval/src/bin/orval.ts

const title = 'orval';

const enablers = ['orval'];

const config = ['orval.config.{js,mjs,ts,mts}'];

const args: Args = {
  config: true,
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveFromAST,
  args,
};

export default plugin;
