import type { Plugin } from '../../types/config.ts';

// https://danger.systems/js/guides/getting_started

const title = 'Danger';

const enablers = ['danger'];

const entry = ['dangerfile.{js,cjs,mjs,ts,mts}', 'Dangerfile.{js,mjs,ts,mts}'];

const plugin: Plugin = {
  title,
  enablers,
  entry,
};

export default plugin;
