import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/eve-extension-package');

for (const isProduction of [false, true]) {
  test(`Find files in the source directory of an Eve extension package (production: ${isProduction})`, async () => {
    const { issues, counters } = await main(await createOptions({ cwd, isProduction }));

    assert.deepEqual(Object.keys(issues.files).sort(), ['ext/lib/unused.ts', 'ext/sandbox.ts']);
    assert.deepEqual(counters, {
      ...baseCounters,
      files: 2,
      processed: 12,
      total: 12,
    });
  });
}
