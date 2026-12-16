import type { Plugin } from '../../types/config.ts';

// https://www.npmx.dev/package/playwright-test

const title = 'playwright-test';

const enablers = ['playwright-test'];

const args = {
  positional: true,
  args: (args: string[]) => args.filter(arg => arg !== 'install' && arg !== 'test'),
  config: true,
};

const plugin: Plugin = {
  title,
  enablers,
  args,
};

export default plugin;
