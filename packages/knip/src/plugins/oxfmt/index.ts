import type { Plugin } from '../../types/config.ts';

// https://oxc.rs/docs/guide/usage/formatter/config.html

const title = 'Oxfmt';

const enablers = ['oxfmt'];

const entry = ['**/.oxfmtrc.json', '**/.oxfmtrc.jsonc', '**/oxfmt.config.{ts,mts}'];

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
