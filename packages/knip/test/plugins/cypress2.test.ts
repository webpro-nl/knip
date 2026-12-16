import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { join } from '../../src/util/path.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';
import { resolveConfigInputs } from '../helpers/resolve-config-inputs.ts';

const cwd = resolve('fixtures/plugins/cypress2');

test('Read a Cypress config from the Cypress directory', async () => {
  const options = await createOptions({ cwd });
  const { counters, hasConfigLoadErrors } = await main(options);

  assert.equal(hasConfigLoadErrors, false);
  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 11,
    total: 11,
  });
});

test('Read the same Cypress inputs from literals as from the loaded CommonJS config', async t => {
  process.env.KNIP_TEST_CYPRESS_BASE_URL = 'http://localhost:3000';
  t.after(() => {
    process.env.KNIP_TEST_CYPRESS_BASE_URL = '';
  });

  const { fromAST, fromLoad } = await resolveConfigInputs('cypress', cwd, join(cwd, 'cypress/a11y.config.cjs'));

  assert.deepEqual(
    fromLoad?.map(input => input.specifier),
    ['a11y/**/*.a11y.js', 'cypress/support/a11y.ts']
  );
  assert.deepEqual(fromAST, { inputs: fromLoad, isLoadConfig: false });
});
