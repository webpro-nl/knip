import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/slidev');

test('Find dependencies and entries with the Slidev plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), ['setup/helpers/unused.ts', 'snippets/unused.ts']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    processed: 17,
    total: 17,
  });
});

test('Find dependencies and entries with the Slidev plugin (production)', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), ['setup/helpers/unused.ts', 'snippets/unused.ts']);
  assert(issues.dependencies['package.json']['@slidev/cli']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    dependencies: 1,
    processed: 14,
    total: 17,
  });
});
