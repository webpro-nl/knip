import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/vercel');
const workspacesCwd = resolve('fixtures/plugins/vercel-workspaces');
const functionsCwd = resolve('fixtures/plugins/vercel-functions');
const buildsCwd = resolve('fixtures/plugins/vercel-builds');
const buildsEmptyCwd = resolve('fixtures/plugins/vercel-builds-empty');
const buildsTomlCwd = resolve('fixtures/plugins/vercel-builds-toml');
const buildsTsCwd = resolve('fixtures/plugins/vercel-builds-ts');
const frameworkCwd = resolve('fixtures/plugins/vercel-framework');
const functionsJsonCwd = resolve('fixtures/plugins/vercel-functions-json');
const proxyCwd = resolve('fixtures/plugins/vercel-proxy');
const commandsCwd = resolve('fixtures/plugins/vercel-commands');
const servicesCwd = resolve('fixtures/plugins/vercel-services');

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

  assert.deepEqual(Object.keys(issues.files).sort(), ['api/.well-known/config.js', 'api/_unused.js', 'api/types.d.ts']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 3,
    processed: 7,
    total: 7,
  });
});

test('Find Vercel Functions in the api directory (production)', async () => {
  const options = await createOptions({ cwd: functionsCwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), ['api/.well-known/config.js', 'api/_unused.js', 'api/types.d.ts']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 3,
    processed: 7,
    total: 7,
  });
});

test('Find no Vercel Functions in the api directory with builds', async () => {
  const options = await createOptions({ cwd: buildsCwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['api/hello.js']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 2,
    total: 2,
  });
});

test('Find Vercel Functions in the api directory with vercel.json', async () => {
  const options = await createOptions({ cwd: functionsJsonCwd, isProduction: true });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 3,
    total: 3,
  });
});

test('Find Vercel Functions in the api directory with an empty builds array', async () => {
  const options = await createOptions({ cwd: buildsEmptyCwd, isProduction: true });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 1,
    total: 1,
  });
});

test('Find no Vercel Functions in the api directory with builds in vercel.toml', async () => {
  const options = await createOptions({ cwd: buildsTomlCwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['api/hello.js']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 1,
    total: 1,
  });
});

test('Find no Vercel Functions in the api directory with builds in vercel.ts', async () => {
  const options = await createOptions({ cwd: buildsTsCwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['api/hello.js']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 1,
    total: 1,
  });
});

test('Find no Vercel Functions in the api directory with a framework that ignores them', async () => {
  const options = await createOptions({ cwd: frameworkCwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['api/hello.js']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 1,
    total: 1,
  });
});

test('Find the Vercel proxy entrypoint', async () => {
  const options = await createOptions({ cwd: proxyCwd, isProduction: true });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 1,
    total: 1,
  });
});

test('Find scripts in Vercel commands', async () => {
  const options = await createOptions({ cwd: commandsCwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.binaries['vercel.json'] ?? {}), ['tsc']);

  assert.deepEqual(counters, {
    ...baseCounters,
    binaries: 1,
    processed: 3,
    total: 3,
  });
});

for (const isProduction of [false, true]) {
  test(`Find the entrypoints of Vercel services in place of functions in the api directory (production: ${isProduction})`, async () => {
    const { issues, counters } = await main(await createOptions({ cwd: servicesCwd, isProduction }));

    assert.deepEqual(Object.keys(issues.files), ['api/unused.ts']);
    assert.deepEqual(counters, {
      ...baseCounters,
      files: 1,
      processed: 5,
      total: 5,
    });
  });
}
