import { Visitor } from 'oxc-parser';
import type { IsPluginEnabled, Plugin, Resolve, ResolveFromAST } from '../../types/config.ts';
import { findProperty } from '../../typescript/ast-helpers.ts';
import { getStringValue } from '../../typescript/ast-nodes.ts';
import { toDependency, toEntry } from '../../util/input.ts';
import { join } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';

// https://hardhat.org/docs

const title = 'Hardhat';

const enablers = ['hardhat'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['hardhat.config.{js,cjs,mjs,ts,cts,mts}'];

const testFiles = '**/*.{js,cjs,mjs,ts,cts,mts}';

const entry: string[] = [`test/${testFiles}`];

const resolve: Resolve = async () => {
  return [toDependency('hardhat')];
};

const resolveFromAST: ResolveFromAST = (program, options) => {
  let tests: any;
  new Visitor({
    ObjectExpression(node) {
      tests ??= findProperty(findProperty(node, 'paths'), 'tests');
    },
  }).visit(program);
  const dir = getStringValue(tests);
  const dirs = new Set(
    dir ? [dir] : ['mocha', 'nodejs'].map(runner => getStringValue(findProperty(tests, runner)) ?? 'test')
  );
  return Array.from(dirs, dir => toEntry(join(options.configFileDir, dir, testFiles)));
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
