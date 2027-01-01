import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/nx-generators');

test('Find local Nx generator factories and executor implementations', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), ['tools/my-plugin/src/foo/factory.ts']);

  assert.deepEqual(counters, {
    ...baseCounters,
    devDependencies: 1,
    files: 1,
    processed: 16,
    total: 16,
  });
});

test('Traverse imports of Nx generators and executors in production mode', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), [
    'tools/my-plugin/scripts/bundle.mjs',
    'tools/my-plugin/scripts/docs.mts',
    'tools/my-plugin/src/foo/factory.ts',
  ]);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 3,
    processed: 16,
    total: 16,
  });
});
