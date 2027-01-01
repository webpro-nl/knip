import type { Plugin } from '../../types/config.ts';

// https://pptr.dev/guides/configuration
// https://github.com/puppeteer/puppeteer/blob/puppeteer-v26.3.0/packages/puppeteer/src/getConfiguration.ts#L112-L128

const title = 'Puppeteer';

const enablers = ['puppeteer'];

const entry = ['.puppeteerrc.{cjs,js}', 'puppeteer.config.{cjs,js}', '.config/puppeteer{rc,.config}.{cjs,js}'];

const plugin: Plugin = {
  title,
  enablers,
  entry,
};

export default plugin;
