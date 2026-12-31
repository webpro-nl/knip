import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from '../../src/util/path.ts';
import { resolve } from '../helpers/resolve.ts';
import { resolveConfigInputs } from '../helpers/resolve-config-inputs.ts';

const cwd = resolve('fixtures/plugins/playwright10');

test('Read the config that npm init playwright creates without loading it', async () => {
  const { fromAST, fromLoad } = await resolveConfigInputs('playwright', cwd, join(cwd, 'playwright.config.ts'));

  assert.deepEqual(fromAST, { inputs: fromLoad, isLoadConfig: false });
});
