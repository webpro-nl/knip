import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/typedoc');

test('Find dependencies and literal entry files with the typedoc plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.devDependencies['package.json']['typedoc']);
  assert(issues.unlisted['typedoc.json']['@appium/typedoc-plugin-appium']);
  assert(issues.unresolved['typedoc.json']['typedoc-plugin-expand-object-like-types']);
  assert(issues.unresolved['package.json']['typedoc-plugin-umami']);
  assert(issues.unresolved['tsconfig.json']['typedoc-plugin-zod']);
  assert(issues.unresolved['typedoc.json']['./dist/index.cjs']);
  assert(!('custom.js' in issues.files));
  assert.deepEqual(Object.keys(issues.files), ['t/custom.js']);

  assert.deepEqual(counters, {
    ...baseCounters,
    devDependencies: 1,
    unlisted: 1,
    unresolved: 4,
    files: 1,
    processed: 3,
    total: 3,
  });
});

test('Find dependencies with the typedoc plugin (--options arg)', async () => {
  const cwd = resolve('fixtures/plugins/typedoc-args');
  const options = await createOptions({ cwd });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 1,
    total: 1,
  });
});

test('Find dependencies in extended configs with the typedoc plugin', async () => {
  const cwd = resolve('fixtures/plugins/typedoc-extends');
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.devDependencies['package.json']), ['typedoc']);

  assert.deepEqual(counters, {
    ...baseCounters,
    devDependencies: 1,
    processed: 1,
    total: 1,
  });
});
