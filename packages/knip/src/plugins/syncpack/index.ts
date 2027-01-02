import type { Args } from '../../types/args.ts';
import type { Plugin } from '../../types/config.ts';
import { toCosmiconfig } from '../../util/plugin-config.ts';

// https://jamiemason.github.io/syncpack/config/syncpackrc/
// https://github.com/JamieMason/syncpack/blob/15.6.0/src/cli/definition.rs#L181-L189

const title = 'Syncpack';

const enablers = ['syncpack'];

const entry = ['package.json', ...toCosmiconfig('syncpack')];

const args: Args = {
  config: ['config'],
};

const plugin: Plugin = {
  title,
  enablers,
  entry,
  args,
};

export default plugin;
