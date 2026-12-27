import type { Args } from '../../types/args.ts';
import type { Plugin, Resolve } from '../../types/config.ts';
import { toDependency } from '../../util/input.ts';
import { toLilconfig } from '../../util/plugin-config.ts';

// https://github.com/ai/size-limit
// Uses lilconfig but with custom searchPlaces
// https://github.com/ai/size-limit/blob/14.3.0/packages/size-limit/get-config.js#L238-L240
// https://github.com/ai/size-limit/blob/14.3.0/packages/size-limit/parse-args.js#L77-L82

const title = 'size-limit';

const enablers = ['size-limit'];

const entry = [...toLilconfig('size-limit', { configDir: false, additionalExtensions: ['mts', 'cts'], rcSuffix: '' })];

const args: Args = {
  config: ['config'],
};

const resolve: Resolve = options => {
  const allDeps = [
    ...Object.keys(options.manifest.dependencies || {}),
    ...Object.keys(options.manifest.devDependencies || {}),
  ];

  const sizeLimitDeps = allDeps.filter(dep => dep.startsWith('@size-limit/'));

  return sizeLimitDeps.map(dep => toDependency(dep));
};

const plugin: Plugin = {
  title,
  enablers,
  entry,
  args,
  resolve,
};

export default plugin;
