import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/prisma-multi-file');

for (const isProduction of [false, true]) {
  test(`Find the multi-file schema relative to the Prisma config file (isProduction: ${isProduction})`, async () => {
    const options = await createOptions({ cwd, isProduction });
    const { counters } = await main(options);

    assert.deepEqual(counters, {
      ...baseCounters,
      processed: isProduction ? 0 : 2,
      total: isProduction ? 0 : 2,
    });
  });
}
