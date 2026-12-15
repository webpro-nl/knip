import type { Plugin } from '../../types/config.ts';

// https://github.com/intlify/bundle-tools/tree/main/packages/unplugin-vue-i18n

const title = '@intlify/unplugin-vue-i18n';

const enablers = ['@intlify/unplugin-vue-i18n'];

const plugin: Plugin = {
  title,
  enablers,
};

export default plugin;
