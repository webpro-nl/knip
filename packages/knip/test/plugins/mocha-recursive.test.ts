import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/mocha-recursive');

test('Find dependencies with the Mocha plugin (recursive)', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(!('test/invoice.ts' in issues.files));
  assert(!('test/unit/prices.cjs' in issues.files));
  assert('test/unit/stray.js' in issues.files);
  assert('test/helpers/server.ts' in issues.files);
  assert('test/fixtures/data.cjs' in issues.files);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 3,
    processed: 5,
    total: 5,
  });
});
