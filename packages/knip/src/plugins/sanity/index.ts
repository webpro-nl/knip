import type { Plugin } from '../../types/config.ts';

// https://www.sanity.io/docs/configuration

const title = 'Sanity';

const enablers = ['sanity'];

const entry = ['sanity.config.{js,jsx,ts,tsx}', 'sanity.cli.{ts,js}', 'sanity.blueprint.{ts,js,json}'];

const plugin: Plugin = {
  title,
  enablers,
  entry,
};

export default plugin;
