import type { Plugin } from '../../types/config.ts';

// https://www.content-collections.dev/docs/configuration

const title = 'Content Collections';

const enablers = ['@content-collections/core'];

const entry = ['content-collections.ts'];

const plugin: Plugin = {
  title,
  enablers,
  entry,
};

export default plugin;
