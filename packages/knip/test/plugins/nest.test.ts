import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/nest');

test('Find dependencies with the nest plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.exports['libs/shared/src/index.ts']['farewell']);

  assert.deepEqual(counters, {
    ...baseCounters,
    exports: 1,
    processed: 11,
    total: 11,
  });
});
