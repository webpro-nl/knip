import type { Plugin } from '../../types/config.ts';

// https://github.com/svg/svgo
// https://github.com/svg/svgo/blob/main/lib/svgo-node.js

const title = 'SVGO';

const enablers = ['svgo', '@svgr/plugin-svgo'];

const entry = ['svgo.config.{js,cjs,mjs}'];

const plugin: Plugin = {
  title,
  enablers,
  entry,
};

export default plugin;
