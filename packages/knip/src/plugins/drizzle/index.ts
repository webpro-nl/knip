import type { Args } from '../../types/args.ts';
import type { IsPluginEnabled, Plugin, ResolveFromAST } from '../../types/config.ts';
import { getStaticConfig } from '../../typescript/ast-helpers.ts';
import { toEntry } from '../../util/input.ts';
import { hasDependency } from '../../util/plugin.ts';
import type { DrizzleConfig } from './types.ts';

// https://orm.drizzle.team/kit-docs/overview

const title = 'Drizzle';

const enablers = ['drizzle-kit'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['drizzle.config.{ts,js,json}'];

const defineConfig = { module: 'drizzle-kit', name: 'defineConfig' };

const resolveFromAST: ResolveFromAST = program => {
  const config: DrizzleConfig | undefined = getStaticConfig(program, { schema: true }, defineConfig);
  if (!config) return { isLoadConfig: true };
  return { inputs: resolveConfig(config), isLoadConfig: false };
};

const resolveConfig = ({ schema }: DrizzleConfig) => {
  if (!schema) return [];
  return [schema].flat().map(id => toEntry(id, { production: true }));
};

const args: Args = {
  binaries: ['drizzle-kit'],
  config: ['config'],
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  resolveFromAST,
  resolveConfig,
  args,
};

export default plugin;
