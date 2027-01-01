import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

test('Find dependencies with the Checkly plugin', async () => {
  const cwd = resolve('fixtures/plugins/checkly');
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.files['monitoring/drafts/search.monitor.ts']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 13,
    total: 13,
  });
});

test('Find dependencies with the Checkly plugin (default checkMatch)', async () => {
  const cwd = resolve('fixtures/plugins/checkly-default-match');
  const options = await createOptions({ cwd });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 2,
    total: 2,
  });
});
