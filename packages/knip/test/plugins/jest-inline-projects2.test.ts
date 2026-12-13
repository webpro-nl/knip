import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/jest-inline-projects2');

test('Resolve testMatch and setup files of inline Jest test projects in their own rootDir', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), [
    'app/test/wrong.int-spec.js',
    'lib/unused.js',
    'packages/other/other.int-spec.js',
  ]);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 3,
    processed: 10,
    total: 10,
  });
});
