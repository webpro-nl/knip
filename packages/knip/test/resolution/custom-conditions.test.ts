import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/resolution/custom-conditions');

test('Resolve an unbuilt workspace package through its source condition', async () => {
  const options = await createOptions({ cwd, isIncludeEntryExports: true });
  const { issues, counters } = await main(options);

  assert(issues.unresolved['packages/analyzer/src/analyzer.ts']['#formats/../src/wave']);
  assert.equal(issues.unresolved['packages/analyzer/src/analyzer.ts']['#metadata'].line, 5);
  assert.deepEqual(issues.files, {});
  assert.deepEqual(Object.keys(issues.exports['packages/analyzer/src/metadata.d.ts']).sort(), [
    'authors',
    'default',
    'homepage',
    'keywords',
    'license',
    'version',
  ]);

  assert.deepEqual(counters, {
    ...baseCounters,
    exports: 6,
    unresolved: 2,
    processed: 5,
    total: 5,
  });
});
