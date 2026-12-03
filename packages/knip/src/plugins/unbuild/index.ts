import type { IsPluginEnabled, Plugin, ResolveFromAST } from '../../types/config.ts';
import { getStaticConfig } from '../../typescript/ast-helpers.ts';
import { toEntry } from '../../util/input.ts';
import { hasDependency } from '../../util/plugin.ts';
import type { UnbuildConfig } from './types.ts';

// https://github.com/unjs/unbuild#unbuild

const title = 'unbuild';

const enablers = ['unbuild'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['build.config.{js,cjs,mjs,ts,mts,cts,json}'];

const resolveConfig = (config: UnbuildConfig) => {
  return [config]
    .flat()
    .map(obj => obj.entries)
    .flatMap(entries => entries?.map(entry => (typeof entry === 'string' ? entry : entry.input)) ?? [])
    .map(id => toEntry(id));
};

const defineBuildConfig = { module: 'unbuild', name: 'defineBuildConfig' };

const hasEntryLists = (config: UnbuildConfig) =>
  [config].flat().every(({ entries }) => entries === undefined || Array.isArray(entries));

const resolveFromAST: ResolveFromAST = program => {
  const config: UnbuildConfig | undefined = getStaticConfig(program, { entries: { input: true } }, defineBuildConfig);
  if (!config || !hasEntryLists(config)) return { isLoadConfig: true };
  return { inputs: resolveConfig(config), isLoadConfig: false };
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  resolveConfig,
  resolveFromAST,
};

export default plugin;
