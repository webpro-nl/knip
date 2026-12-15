import type { Plugin } from '../../types/config.ts';

// https://lingui.dev/ref/conf
// https://github.com/lingui/js-lingui/blob/v6.10.1/packages/conf/src/getConfig.ts

const title = 'Lingui';

const enablers = ['@lingui/cli'];

const entry = ['lingui.config.{js,cjs,ts,mjs}', '.linguirc.{js,ts}'];

const args = {
  config: ['config'],
};

const plugin: Plugin = {
  title,
  enablers,
  entry,
  args,
};

export default plugin;
