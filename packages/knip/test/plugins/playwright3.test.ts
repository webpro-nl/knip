import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/playwright3');

test('Find dependencies with the Playwright plugin', async () => {
  const options = await createOptions({ cwd });
  const { counters, issues } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 3,
    processed: 13,
    total: 13,
  });
  assert.deepEqual(Object.keys(issues.files).sort(), [
    'e2e/tests/login.spec.ts',
    'launch.mjs',
    'tests/cart/stale.e2e.ts',
  ]);
});
