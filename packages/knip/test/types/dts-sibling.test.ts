import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/types/dts-sibling');

test('Include declaration files next to used JavaScript files', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), ['lib/owl.d.ts', 'lib/owl.js']);
  assert(issues.types['lib/kinds.d.ts']['Unused']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    types: 1,
    processed: 14,
    total: 14,
  });
});
