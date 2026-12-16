import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/vite-mode');

test('Find Vite entries and Vitest project setup files in default and custom modes', async () => {
  const options = await createOptions({ cwd, args: { include: ['files'] } });
  const { counters, hasConfigLoadErrors } = await main(options);

  assert.equal(hasConfigLoadErrors, false);
  assert.deepEqual(counters, { ...baseCounters, processed: 5, total: 5 });
});
