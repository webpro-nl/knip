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
  assert.deepEqual(Object.keys(issues.files).sort(), ['history.ts', 'src/db/schema/nested/posts.ts']);
  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    processed: 16,
    total: 16,
  });
});
