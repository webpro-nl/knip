import assert from 'node:assert/strict';
import test from 'node:test';
import { createGraphExplorer } from '../../src/graph-explorer/explorer.ts';
import type { DependencyNode } from '../../src/graph-explorer/operations/get-dependency-usage.ts';
import { run } from '../../src/run.ts';
import { createSession } from '../../src/session/session.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/dependencies/session-dependencies');
const entry = resolve('fixtures/dependencies/session-dependencies/src/index.ts');

const assertLodashImport = (imports: DependencyNode[]) => {
  const usage = imports.find(item => item.filePath === entry);
  assert(usage);
  assert.equal(usage.line, 1);
  assert.equal(usage.col, 26);
  assert.equal(usage.pos, 25);
};

test('Get dependency usage from module graph', async () => {
  const options = await createOptions({ cwd, isSession: true });
  const { session } = await run(options);

  assert(session, 'Session should be available when isSession is true');

  const graph = session.getGraph();
  const entryPaths = session.getEntryPaths();
  const explorer = createGraphExplorer(graph, entryPaths);

  const allUsage = explorer.getDependencyUsage();
  const lodashUsage = explorer.getDependencyUsage('lodash').get('lodash');
  const zodUsage = explorer.getDependencyUsage(/z(o|a)d/).get('zod');
  const unusedUsage = explorer.getDependencyUsage('unused-dep').get('unused-dep');

  assert.equal(allUsage.size, 2);
  assert(lodashUsage);
  assert(zodUsage);
  assert.equal(lodashUsage.imports.length, 2);
  assert.equal(zodUsage.imports.length, 2);
  assert.equal(unusedUsage, undefined);
  assertLodashImport(lodashUsage.imports);
});

test('Get dependency usage via describePackageJson', async () => {
  const options = await createOptions({ cwd, isSession: true });
  const session = await createSession(options);

  const { dependenciesUsage } = session.describePackageJson();
  const lodashUsage = dependenciesUsage.get('lodash');
  const zodUsage = dependenciesUsage.get('zod');
  const unusedUsage = dependenciesUsage.get('unused-dep');

  assert(lodashUsage);
  assert.equal(lodashUsage.imports.length, 2);
  assert(zodUsage);
  assert.equal(zodUsage.imports.length, 2);
  assert.equal(unusedUsage, undefined);
  assert.equal(dependenciesUsage.size, 2);
  assertLodashImport(lodashUsage.imports);
});
