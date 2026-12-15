import type { Plugin } from '../../types/config.ts';
import { toC12config } from '../../util/plugin-config.ts';

// https://github.com/antfu-collective/bumpp#bumpp

const title = 'bumpp';

const enablers = ['bumpp'];

const entry = ['package.json', ...toC12config('bump')];

const plugin: Plugin = {
  title,
  enablers,
  entry,
};

export default plugin;
