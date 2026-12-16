import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/encore');

test('Find entry files with the Encore plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['monitor/report.ts']);
  assert.deepEqual(counters, { ...baseCounters, files: 1, processed: 8, total: 8 });
});

test('Find entry files with the Encore plugin (production)', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['monitor/report.ts']);
  assert.deepEqual(counters, { ...baseCounters, files: 1, processed: 8, total: 8 });
});

test('Keep other generated files out of the Encore project files', async () => {
  const options = await createOptions({ cwd, gitignore: false });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['monitor/report.ts']);
  assert.deepEqual(counters, { ...baseCounters, files: 1, processed: 8, total: 8 });
});
