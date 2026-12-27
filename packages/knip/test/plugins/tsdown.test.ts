import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/tsdown');

test('Find dependencies with the tsdown plugin', async () => {
  const options = await createOptions({ cwd });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 12,
    total: 12,
  });
});

test('Find publint and attw in tsdown configs', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/plugins/tsdown-workspace') });
  const { issues, counters } = await main(options);

  const unused = Object.values(issues.devDependencies).flatMap(issues =>
    Object.values(issues).map(issue => `${issue.workspace}: ${issue.symbol}`)
  );
  assert.deepEqual(unused.sort(), [
    'packages/disabled: @arethetypeswrong/core',
    'packages/disabled: publint',
    'packages/json: @arethetypeswrong/core',
    'packages/manifest: publint',
    'packages/variable: @arethetypeswrong/core',
  ]);

  assert.deepEqual(counters, {
    ...baseCounters,
    devDependencies: 5,
    processed: 10,
    total: 10,
  });
});

test('tsdown plugin does not flag @tsdown/css optional peer deps as unused', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/plugins/tsdown2') });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 2,
    total: 2,
  });
});
