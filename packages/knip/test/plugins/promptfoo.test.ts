import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/promptfoo');

test('Find dependencies with the promptfoo plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  // Only a test variable names this file
  assert(issues.files['evals/not-a-reference.js']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 13,
    total: 13,
  });
});

test('Find dependencies with the promptfoo plugin (TypeScript config)', async () => {
  const cwd = resolve('fixtures/plugins/promptfoo2');
  const options = await createOptions({ cwd });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 3,
    total: 3,
  });
});
