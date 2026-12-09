import type { Plugin } from '../../types/config.ts';

// https://github.com/plopjs/plop/blob/main/README.md

const title = 'Plop';

const enablers = ['plop'];

const entry = ['plopfile.{cjs,mjs,js,ts}'];

const args = {
  config: ['plopfile'],
};

const plugin: Plugin = {
  title,
  enablers,
  entry,
  args,
};

export default plugin;
