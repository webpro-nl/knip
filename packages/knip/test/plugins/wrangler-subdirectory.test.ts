import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/wrangler-subdirectory');

test('Resolve Worker entry points and environment build commands from their respective directories', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), ['handler.ts', 'preview.ts']);
  assert.deepEqual(counters, { ...baseCounters, files: 2, processed: 7, total: 7 });
});

test('Keep environment Workers in production without their build scripts', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), ['handler.ts', 'preview.ts', 'scripts/prepare.cjs']);
  assert.deepEqual(counters, { ...baseCounters, files: 3, processed: 7, total: 7 });
});
