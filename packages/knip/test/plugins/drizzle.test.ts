import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/drizzle');

test('Find Drizzle schemas in static, dynamic and JSON configs', async () => {
  const options = await createOptions({ cwd });
  const { counters, issues, hasConfigLoadErrors } = await main(options);

  assert.equal(hasConfigLoadErrors, false);
  assert.deepEqual(Object.keys(issues.files), ['history.ts']);
  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 12,
    total: 12,
  });
});
