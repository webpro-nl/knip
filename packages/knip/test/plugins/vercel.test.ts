import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/vercel');
const workspacesCwd = resolve('fixtures/plugins/vercel-workspaces');
const functionsCwd = resolve('fixtures/plugins/vercel-functions');

test('Find dependencies with the vercel plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(issues.files, {});

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 2,
    total: 2,
  });
});

test('Find Vercel config files in workspace roots', async () => {
  const options = await createOptions({ cwd: workspacesCwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(issues.files, {});

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 2,
    total: 2,
  });
});

test('Find Vercel Functions in the api directory', async () => {
  const options = await createOptions({ cwd: functionsCwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['api/_unused.js']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 4,
    total: 4,
  });
});

test('Find Vercel Functions in the api directory (production)', async () => {
  const options = await createOptions({ cwd: functionsCwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['api/_unused.js']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 4,
    total: 4,
  });
});
