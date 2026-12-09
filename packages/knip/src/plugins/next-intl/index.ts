import type { Plugin } from '../../types/config.ts';

// https://next-intl.dev/docs/getting-started/app-router

const title = 'next-intl';

const enablers = ['next-intl'];

const production = ['{src/,}i18n/request.{js,jsx,ts,tsx}'];

const plugin: Plugin = {
  title,
  enablers,
  production,
};

export default plugin;
