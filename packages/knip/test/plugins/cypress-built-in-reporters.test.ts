import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/cypress-built-in-reporters');

test('Ignore built-in Cypress reporters and find component tests with the default spec pattern', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.unresolved['cypress.config.ts']['github-actions']);

  assert.deepEqual(counters, {
    ...baseCounters,
    unresolved: 1,
    processed: 6,
    total: 6,
  });
});
