import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/types/type-in-re-exported-value');

test('Keep types in the signature of exports that an entry file re-exports', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.exports['fruit.ts']['plantSeed']);
  assert(issues.types['fruit.ts']['Seed']);

  assert.deepEqual(counters, {
    ...baseCounters,
    exports: 1,
    types: 1,
    processed: 2,
    total: 2,
  });
});

test('Report types in the signature of unused entry exports (include entry exports)', async () => {
  const options = await createOptions({ cwd, isIncludeEntryExports: true });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.exports['index.ts']), ['pickFruit', 'fill']);
  assert.deepEqual(Object.keys(issues.exports['fruit.ts']), ['pickFruit', 'fillBasket', 'plantSeed']);
  assert.deepEqual(Object.keys(issues.types['fruit.ts']), ['Fruit', 'BasketOptions', 'Seed']);

  assert.deepEqual(counters, {
    ...baseCounters,
    exports: 5,
    types: 3,
    processed: 2,
    total: 2,
  });
});
