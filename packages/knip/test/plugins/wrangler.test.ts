import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/wrangler');

test('Find entry files and build command inputs with the wrangler plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), ['site/index.js', 'v/worker.ts']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    processed: 10,
    total: 10,
  });
});

test('Find Worker entry files in scripts with the wrangler plugin (production)', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 3,
    dependencies: 1,
    processed: 10,
    total: 10,
  });
});
