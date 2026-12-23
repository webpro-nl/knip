import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { toModule, toDependency, toEntryPath } from '../../util/input.ts';
import { isInternal } from '../../util/path.ts';
import type { PandaCSSConfig } from './types.ts';

// https://panda-css.com/docs/references/config

const title = 'Panda CSS';

const enablers = ['@pandacss/dev'];

const config = ['panda.config.{ts,js,mjs,cjs,mts,cts}'];

const resolveConfig: ResolveConfig<PandaCSSConfig> = (config, options) => {
  const presets = (config.presets ?? []).filter((preset): preset is string => typeof preset === 'string');
  const inputs = presets.map(id => toModule(id));
  if (config.designSystem) {
    const manifest = `${config.designSystem}/panda/lib.json`;
    const resolve = isInternal(config.designSystem) ? toEntryPath : toDependency;
    inputs.push(resolve(manifest, { dir: options.cwd }));
  }
  return [...inputs, toDependency('postcss')];
};

const args: Args = {
  binaries: ['panda', 'pandacss'],
  config: true,
};

const note =
  'The plugin tracks dependencies referenced by strings in `presets` and the Panda CSS v2 `designSystem` option, including workspace packages.';

/** @public */
export const docs = { note };

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
  args,
};

export default plugin;
