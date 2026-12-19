import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/dependencies/strict-source-types');

test('Report unlisted and unresolved type-only imports in strict mode', async () => {
  const { issues, counters } = await main(await createOptions({ cwd, isStrict: true }));

  assert(issues.unlisted['index.ts']?.yaml);
  assert(issues.unlisted['index.ts']?.['missing-package']);
  assert(issues.unresolved['index.ts']?.['./missing.js']);
  assert(issues.dependencies['package.json']['oxc-resolver']);
  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 1,
    unlisted: 2,
    unresolved: 1,
    processed: 1,
    total: 1,
  });
});

test('Count type-only imports as dependency usage in production mode', async () => {
  const { issues, counters } = await main(await createOptions({ cwd, isProduction: true }));

  assert(issues.unlisted['index.ts']?.yaml);
  assert(issues.unlisted['index.ts']?.['missing-package']);
  assert(issues.unresolved['index.ts']?.['./missing.js']);
  assert.deepEqual(counters, {
    ...baseCounters,
    unlisted: 2,
    unresolved: 1,
    processed: 1,
    total: 1,
  });
});
