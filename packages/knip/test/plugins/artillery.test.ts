import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/artillery');

test('Find dependencies with the artillery plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters, hasConfigLoadErrors } = await main(options);

  assert.equal(hasConfigLoadErrors, false);

  assert(issues.unlisted['load/common.yml']['artillery-plugin-faker']);

  assert.deepEqual(counters, {
    ...baseCounters,
    unlisted: 1,
    processed: 3,
    total: 3,
  });
});
