import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { toModule, toDependency } from '../../util/input.ts';
import type { PandaCSSConfig } from './types.ts';

// https://panda-css.com/docs/references/config

const title = 'Panda CSS';

const enablers = ['@pandacss/dev'];

const config = ['panda.config.{ts,js,mjs,cjs,mts,cts}'];

const resolveConfig: ResolveConfig<PandaCSSConfig> = config => {
  const presets = (config.presets ?? []).filter((preset): preset is string => typeof preset === 'string');
  return [...presets.map(id => toModule(id)), toDependency('postcss')];
};

const args: Args = {
  binaries: ['panda', 'pandacss'],
  config: true,
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
  args,
};

export default plugin;
