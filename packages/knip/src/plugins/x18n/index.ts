import type { Plugin } from '../../types/config.ts';

// https://x18n.dev/references/config
// https://github.com/x18n-dev/x18n/blob/v0.3.4/packages/node/src/config.ts#L11

const title = 'x18n';

const enablers = ['@x18n/cli', '@x18n/core'];

const entry = ['x18n.config.{ts,mts,js,mjs}'];

const plugin: Plugin = {
  title,
  enablers,
  entry,
};

export default plugin;
