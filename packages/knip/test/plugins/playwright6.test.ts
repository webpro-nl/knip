import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/playwright6');

test('Match a testMatch pattern at any depth in testDir, except testIgnore', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert('tests/retired/old.e2e.ts' in issues.files);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 5,
    total: 5,
  });
});
