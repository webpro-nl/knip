import type { Plugin } from '../../types/config.ts';

// https://github.com/JoshuaKGoldberg/create-typescript-app

const title = 'create-typescript-app';

const enablers = ['create-typescript-app'];

const entry = ['create-typescript-app.config.{js,cjs,mjs,ts}'];

const plugin: Plugin = {
  enablers,
  entry,
  title,
};

export default plugin;
