import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/dependencies/optional-dependencies-strict');

test('Listed optionalDependencies in strict mode should not be reported as unlisted dependencies', async () => {
  const options = await createOptions({ cwd, isStrict: true });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.unlisted['index.ts']), ['prettier']);
  assert.deepEqual(Object.keys(issues.unlisted['types.d.ts']), ['yaml']);

  assert.deepEqual(counters, {
    ...baseCounters,
    unlisted: 2,
    processed: 2,
    total: 2,
  });
});
