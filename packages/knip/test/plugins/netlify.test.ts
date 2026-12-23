import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/netlify');

test('Find dependencies with the Netlify plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.unlisted['netlify.toml']['netlify-plugin-check-output-for-puppy-references']);
  assert(issues.unlisted['netlify.toml']['package-1']);
  assert(issues.unlisted['netlify.toml']['package-2']);
  assert(issues.unlisted['netlify.toml']['package-3']);
  assert(issues.unlisted['netlify.toml']['package-4']);

  assert.deepEqual(Object.keys(issues.files).sort(), [
    'myedgefunctions/tracker/helper.ts',
    'myedgefunctions/tracker/old.ts',
    'myfunctions/bar/helper.ts',
    'myfunctions/bar/nested/thing.ts',
  ]);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 4,
    devDependencies: 1,
    unlisted: 5,
    processed: 17,
    total: 17,
  });
});

test('Find dependencies with the Netlify plugin in a workspace package', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/plugins/netlify-monorepo') });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), []);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 1,
    total: 1,
  });
});

test('Find dependencies with the Netlify plugin from a workspace package directory', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/plugins/netlify-monorepo/packages/site') });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), []);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 1,
    total: 1,
  });
});

test('Find dependencies with the Netlify plugin when the config is inside the base directory', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/plugins/netlify-base-inside/site') });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), []);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 1,
    total: 1,
  });
});

test('Find dependencies with the Netlify plugin without a config file', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/plugins/netlify-no-config') });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), [
    'netlify/edge-functions/foo/helper.ts',
    'netlify/functions/bar/nested/thing.ts',
    'netlify/functions/foo/helper.ts',
  ]);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 3,
    devDependencies: 1,
    processed: 9,
    total: 9,
  });
});

test('Find dependencies with the Netlify plugin using a base directory', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/plugins/netlify-base') });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.unlisted['netlify.toml']).sort(), ['top-dep']);

  assert.deepEqual(Object.keys(issues.files).sort(), ['site/functions-legacy/api/helper.ts']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    devDependencies: 1,
    unlisted: 1,
    processed: 10,
    total: 10,
  });
});

test('Find dependencies with the Netlify plugin and Vitest', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/plugins/netlify-vitest') });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), []);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 3,
    total: 3,
  });
});

test('Find dependencies with the Netlify plugin (production)', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.unlisted['netlify.toml']).sort(), [
    'package-1',
    'package-2',
    'package-3',
    'package-4',
  ]);

  assert.deepEqual(Object.keys(issues.files).sort(), [
    'myedgefunctions/tracker/helper.ts',
    'myedgefunctions/tracker/old.ts',
    'myfunctions/bar/helper.ts',
    'myfunctions/bar/nested/thing.ts',
  ]);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 4,
    unlisted: 4,
    processed: 16,
    total: 17,
  });
});

test('Find dependencies with the Netlify plugin using the build functions directory', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/plugins/netlify-build-functions') });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), []);
  assert.deepEqual(Object.keys(issues.dependencies), []);

  assert.deepEqual(counters, {
    ...baseCounters,
    devDependencies: 1,
    processed: 1,
    total: 1,
  });
});
