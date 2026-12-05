import type { IsPluginEnabled, Plugin, Resolve, ResolveFromAST } from '../../types/config.ts';
import { collectPropertyValues } from '../../typescript/ast-helpers.ts';
import { toDependency, toEntry } from '../../util/input.ts';
import { join } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';

// https://hardhat.org/docs

const title = 'Hardhat';

const enablers = ['hardhat'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['hardhat.config.{js,cjs,mjs,ts,cts,mts}'];

const entry: string[] = ['hardhat.config.{js,cjs,mjs,ts,cts,mts}'];

const resolve: Resolve = async () => {
  return [toDependency('hardhat')];
};

const resolveFromAST: ResolveFromAST = (program, options) => {
  const tests = collectPropertyValues(program, 'tests');
  const dirs = tests.size > 0 ? tests : ['test'];
  return Array.from(dirs, dir => toEntry(join(options.configFileDir, dir, '**/*.{js,cjs,mjs,ts,cts,mts}')));
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  entry,
  resolve,
  resolveFromAST,
};

export default plugin;
