import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/webpack-alias');

test('Resolve webpack alias arrays and restrict exact aliases to the module itself', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['src/shim/button.js']);
  assert.deepEqual(counters, { ...baseCounters, files: 1, processed: 5, total: 5 });
});
