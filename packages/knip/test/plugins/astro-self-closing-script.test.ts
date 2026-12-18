import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/astro-self-closing-script');

test('Handle <script> tags in .astro', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), [
    'src/lib/unused.ts',
    'src/scripts/inline.ts',
    'src/scripts/module.ts',
    'src/scripts/unused.ts',
  ]);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 4,
    processed: 11,
    total: 11,
  });
});
