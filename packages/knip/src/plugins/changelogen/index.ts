import type { Plugin } from '../../types/config.ts';
import { toC12config } from '../../util/plugin-config.ts';

// https://github.com/unjs/changelogen

const title = 'Changelogen';

const enablers = ['changelogen'];

const entry = ['package.json', ...toC12config('changelog')];

const isRootOnly = true;

const plugin: Plugin = {
  title,
  enablers,
  isRootOnly,
  entry,
};

export default plugin;
