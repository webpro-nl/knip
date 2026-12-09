import type { Plugin } from '../../types/config.ts';

// https://docs.temporal.io/develop/typescript/core-application

const title = 'Temporal.io';

const enablers = ['@temporalio/worker'];

const production = ['src/workflows{,/index}.{js,cjs,mjs,ts,cts,mts}'];

const plugin: Plugin = {
  title,
  enablers,
  production,
};

export default plugin;
