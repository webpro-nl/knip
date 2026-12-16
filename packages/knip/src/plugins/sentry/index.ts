import type { Plugin } from '../../types/config.ts';

// https://docs.sentry.io/platforms/javascript/configuration/

const title = 'Sentry';

const enablers = [/^@sentry\//];

const production = ['sentry.{client,server,edge}.config.{js,ts}'];

const plugin: Plugin = {
  title,
  enablers,
  production,
};

export default plugin;
