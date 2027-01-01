import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/typescript-transform-plugins');

test('Find transformers in tsconfig plugins', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.unresolved['tsconfig.json']['unlisted-transform']);

  assert.deepEqual(counters, {
    ...baseCounters,
    unresolved: 1,
    processed: 2,
    total: 2,
  });
});
