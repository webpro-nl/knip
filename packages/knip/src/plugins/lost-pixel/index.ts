import type { Plugin } from '../../types/config.ts';

// https://docs.lost-pixel.com/user-docs/api-reference/lost-pixel.config.js-or-ts

const title = 'Lost Pixel';

const enablers = ['lost-pixel'];

const entry = ['lostpixel.config.{js,ts}'];

const plugin: Plugin = {
  title,
  enablers,
  entry,
};

export default plugin;
