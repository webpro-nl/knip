import type { Plugin } from '../../types/config.ts';

// https://vercel.com/docs/project-configuration

const title = 'Vercel';

const enablers = ['@vercel/config'];

const entry = ['vercel.{js,mjs,cjs,ts,mts}'];

const plugin: Plugin = {
  title,
  enablers,
  entry,
};

export default plugin;
