import type { Plugin } from '../../types/config.ts';

// https://rslint.rs/config/configuration-file

const title = 'Rslint';

const enablers = ['@rslint/core'];

const entry = ['rslint.config.{js,mjs,ts,mts}'];

const args = {
  config: true,
};

const plugin: Plugin = {
  title,
  enablers,
  entry,
  args,
};

export default plugin;
