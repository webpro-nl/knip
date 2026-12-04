import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/resolution/tsconfig-module-suffixes');

test('Resolve modules using tsconfig compilerOptions.moduleSuffixes per workspace', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), ['foo.ts', 'packages/plain/only-ios.ios.ts']);
  assert(issues.unresolved['packages/plain/index.ts']['./only-ios']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    unresolved: 1,
    processed: 12,
    total: 12,
  });
});
