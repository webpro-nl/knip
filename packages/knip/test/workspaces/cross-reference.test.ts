import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/workspaces/cross-reference');

test('Resolve imports in separate workspaces without entry file', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.exports['packages/lib-a/mod-a.ts']['unused']);
  assert(issues.exports['packages/lib-b/mod-b.ts']['unused']);

  assert.deepEqual(counters, {
    ...baseCounters,
    exports: 2,
    processed: 4,
    total: 4,
  });
});

test('Reports a cycle between workspaces when the workspace of its first file is selected', async () => {
  const options = await createOptions({ cwd, workspace: 'packages/lib-a', args: { cycles: true } });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.cycles['packages/lib-a/mod-a.ts']), [
    'packages/lib-a/mod-a.ts → packages/lib-b/mod-b.ts',
  ]);
  assert.equal(counters.cycles, 1);
});

test('Does not move a cycle between workspaces to the selected workspace', async () => {
  const options = await createOptions({ cwd, workspace: 'packages/lib-b', args: { cycles: true } });
  const { counters } = await main(options);

  assert.equal(counters.cycles, 0);
});

test('Starts a cycle at its first file by path relative to the root', async () => {
  const cwd = resolve('fixtures/workspaces/cross-reference/packages/lib-a');
  const options = await createOptions({ cwd, args: { cycles: true, config: 'workspace-outside-root.json' } });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.cycles['../lib-b/mod-b.ts']), ['../lib-b/mod-b.ts → mod-a.ts']);
  assert.equal(counters.cycles, 1);
});
