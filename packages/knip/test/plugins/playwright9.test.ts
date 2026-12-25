import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { join } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';
import { resolveConfigInputs } from '../helpers/resolve-config-inputs.ts';

const cwd = resolve('fixtures/plugins/playwright9');

test('Read static Playwright config from AST without executing it', async () => {
  const options = await createOptions({ cwd });
  const { counters, hasConfigLoadErrors } = await main(options);

  assert.equal(hasConfigLoadErrors, false);
  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 3,
    total: 3,
  });
});

test('Read the same Playwright inputs from literals as from the loaded config', async t => {
  process.env.KNIP_TEST_PLAYWRIGHT_URL = 'http://localhost:3000';
  t.after(() => {
    process.env.KNIP_TEST_PLAYWRIGHT_URL = '';
  });

  const { fromAST, fromLoad } = await resolveConfigInputs('playwright', cwd, join(cwd, 'playwright.config.ts'));

  assert.deepEqual(fromAST, { inputs: fromLoad, isLoadConfig: false });
});
