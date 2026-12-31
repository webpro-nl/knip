import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/namespaces/namespace-in-jsx');

test('Treat namespace in JSX attribute or spread as used', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.exports).sort(), ['icons.tsx', 'labels.ts']);
  assert(issues.exports['icons.tsx']['icons.Moon']);
  assert(issues.exports['labels.ts']['labels.save']);
  assert(issues.exports['labels.ts']['labels.cancel']);

  assert.deepEqual(counters, {
    ...baseCounters,
    exports: 3,
    processed: 6,
    total: 6,
  });
});
