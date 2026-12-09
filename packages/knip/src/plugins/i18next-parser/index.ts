import type { Plugin } from '../../types/config.ts';

// https://github.com/i18next/i18next-parser

const title = 'i18next Parser';

const enablers = ['i18next-parser'];

const entry = ['i18next-parser.config.{js,mjs,json,ts,yaml,yml}'];

const args = {
  binaries: ['i18next'],
  config: true,
};

const plugin: Plugin = {
  title,
  enablers,
  entry,
  args,
};

export default plugin;
