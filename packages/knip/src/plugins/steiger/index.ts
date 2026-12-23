import type { Plugin } from '../../types/config.ts';
import { toCosmiconfig } from '../../util/plugin-config.ts';

// https://github.com/feature-sliced/steiger/blob/171e12e2d6e65a959da849a317c698915c0ed04a/packages/steiger/README.md
// https://github.com/feature-sliced/steiger/blob/171e12e2d6e65a959da849a317c698915c0ed04a/packages/steiger/src/cli.ts#L24-L56
// https://github.com/cosmiconfig/cosmiconfig/blob/v10.0.1/src/defaults.ts#L3-L26

const title = 'Steiger';

const enablers = ['steiger'];

const entry = [...toCosmiconfig('steiger')];

const args = {
  config: true,
};

const plugin: Plugin = {
  title,
  enablers,
  entry,
  args,
};

export default plugin;
