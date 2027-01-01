import type { Args } from '../../types/args.ts';
import type { Plugin } from '../../types/config.ts';

// https://github.com/svg/svgo
// https://github.com/svg/svgo/blob/main/lib/svgo-node.js
// https://github.com/svg/svgo/blob/v4.1.0/lib/svgo/coa.js

const title = 'SVGO';

const enablers = ['svgo', '@svgr/plugin-svgo'];

const entry = ['svgo.config.{js,cjs,mjs}'];

const args: Args = {
  config: ['config'],
};

const plugin: Plugin = {
  title,
  enablers,
  entry,
  args,
};

export default plugin;
