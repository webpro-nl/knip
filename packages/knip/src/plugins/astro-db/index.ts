import type { Plugin } from '../../types/config.ts';

// https://docs.astro.build/en/guides/astro-db/

const title = 'Astro DB';

const enablers = ['@astrojs/db'];

const entry = ['db/config.{js,ts}', 'db/seed.{js,ts}'];

const plugin: Plugin = {
  title,
  enablers,
  entry,
};

export default plugin;
