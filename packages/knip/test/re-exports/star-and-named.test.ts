import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/re-exports/star-and-named');

test('Follow star re-export next to named re-export of the same module', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.equal(issues.exports['basket.ts']['banana'].symbol, 'banana');

  assert.deepEqual(counters, {
    ...baseCounters,
    exports: 1,
    processed: 6,
    total: 6,
  });
});
