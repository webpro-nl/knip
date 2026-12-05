import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

test('Find dependencies with the starlight plugin', async () => {
  const cwd = resolve('fixtures/plugins/starlight/base');
  const options = await createOptions({ cwd });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 3,
    total: 3,
  });
});

test('Find custom CSS with the starlight plugin', async () => {
  const cwd = resolve('fixtures/plugins/starlight/custom-css');
  const options = await createOptions({ cwd });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 1,
    processed: 3,
    total: 3,
    files: 1,
  });
});

test('Find Starlight components in a config object using satisfies', async () => {
  const cwd = resolve('fixtures/plugins/starlight/satisfies');
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['components/Unused.astro']);
  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 3,
    total: 3,
  });
});

test('Find route middleware with the starlight plugin', async () => {
  const cwd = resolve('fixtures/plugins/starlight/route-middleware');
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), []);
  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 2,
    total: 2,
  });
});
