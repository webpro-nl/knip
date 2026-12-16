import type { Plugin } from '../../types/config.ts';
import { toCosmiconfig } from '../../util/plugin-config.ts';

// https://jamiemason.github.io/syncpack/config/syncpackrc/

const title = 'Syncpack';

const enablers = ['syncpack'];

const entry = ['package.json', ...toCosmiconfig('syncpack')];

const plugin: Plugin = {
  title,
  enablers,
  entry,
};

export default plugin;
