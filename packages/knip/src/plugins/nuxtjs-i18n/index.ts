import type { Plugin } from '../../types/config.ts';

// https://i18n.nuxtjs.org

const title = '@nuxtjs/i18n';

const enablers = ['@nuxtjs/i18n'];

const entry = ['i18n.config.{js,mjs,ts}', 'i18n/i18n.config.{js,mjs,ts}'];

const plugin: Plugin = {
  title,
  enablers,
  entry,
};

export default plugin;
