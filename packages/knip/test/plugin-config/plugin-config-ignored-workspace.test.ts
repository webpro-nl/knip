import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugin-config/plugin-config-ignored-workspace');

test('Skip plugin config files handed over to an ignored workspace', async () => {
  const { issues, counters } = await main(await createOptions({ cwd }));

  assert.deepEqual(issues.unlisted, {});

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 2,
    total: 2,
  });
});
