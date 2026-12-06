import type { Args } from '../../types/args.ts';
import type { IsPluginEnabled, Plugin, ResolveFromAST } from '../../types/config.ts';
import { getStaticConfig } from '../../typescript/ast-helpers.ts';
import { isDirectory } from '../../util/fs.ts';
import { toEntry } from '../../util/input.ts';
import { join } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';
import type { DrizzleConfig } from './types.ts';

// https://orm.drizzle.team/kit-docs/overview

const title = 'Drizzle';

const enablers = ['drizzle-kit'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['drizzle.config.{ts,js,json}'];

const defineConfig = { module: 'drizzle-kit', name: 'defineConfig' };

// drizzle-kit reads the files directly inside a schema folder (prepareFilenames)
const toSchemaPattern = (id: string, cwd: string) =>
  isDirectory(cwd, id) ? join(id, '*.{ts,js,cjs,mjs,mts,cts}') : id;

const resolveFromAST: ResolveFromAST = (program, options) => {
  const config: DrizzleConfig | undefined = getStaticConfig(program, { schema: true }, defineConfig);
  if (!config) return { isLoadConfig: true };
  return { inputs: resolveConfig(config, options), isLoadConfig: false };
};

const resolveConfig = ({ schema }: DrizzleConfig, { cwd }: { cwd: string }) => {
  if (!schema) return [];
  return [schema].flat().map(id => toEntry(toSchemaPattern(id, cwd), { production: true }));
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
