import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/tanstack-start-vite');

test('Find entries in the source directory of the TanStack Start Vite plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), ['web/app/client.tsx', 'web/src/router.tsx']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    processed: 8,
    total: 8,
  });
});

test('Find entries in the source directory of the TanStack Start Vite plugin (production)', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), ['web/app/client.tsx', 'web/src/router.tsx']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    processed: 7,
    total: 7,
  });
});
