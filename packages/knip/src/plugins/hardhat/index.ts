import { Visitor } from 'oxc-parser';
import type { Args } from '../../types/args.ts';
import type { Plugin, Resolve, ResolveFromAST } from '../../types/config.ts';
import { findProperty } from '../../typescript/ast-helpers.ts';
import { getStringValue } from '../../typescript/ast-nodes.ts';
import { toDependency, toEntry } from '../../util/input.ts';
import { join } from '../../util/path.ts';

// https://hardhat.org/docs
// https://github.com/NomicFoundation/hardhat/blob/hardhat%403.25.0/packages/hardhat/src/internal/builtin-global-options.ts

const title = 'Hardhat';

const enablers = ['hardhat'];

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
  // Hardhat 2 resolves from the config file, Hardhat 3 from the closest package.json
  const roots = new Set([options.configFileDir, options.cwd]);
  return Array.from(roots).flatMap(root => Array.from(dirs, dir => toEntry(join(root, dir, testFiles))));
};

const args: Args = {
  config: ['config'],
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  entry,
  resolve,
  resolveFromAST,
  args,
};

export default plugin;
