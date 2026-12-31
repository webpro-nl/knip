import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/svgo');

test('Find dependencies with the SVGO plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(!('config/svgo.custom.config.mjs' in issues.files));
  assert(!('config/svgo.plugins.mjs' in issues.files));
  assert(!('config/svgo.brand.config.cjs' in issues.files));

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 4,
    total: 4,
  });
});
