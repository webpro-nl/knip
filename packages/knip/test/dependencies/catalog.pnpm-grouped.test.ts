import assert from 'node:assert/strict';
import { test } from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

test('Should read grouped default catalog entries and ignore catalog settings', async () => {
  const cwd = resolve('fixtures/dependencies/catalog-pnpm-grouped');
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.catalog['pnpm-workspace.yaml']['default.lodash']);
  assert.equal(issues.catalog['pnpm-workspace.yaml']['default.lodash'].line, 10);
  assert(!issues.catalog['pnpm-workspace.yaml']['default.react']);
  assert(!issues.catalog['pnpm-workspace.yaml']['default.unused']);
  assert(!issues.catalog['pnpm-workspace.yaml']['default.entries']);
  assert(!issues.catalog['pnpm-workspace.yaml']['default.mode']);
  assert(!issues.catalog['pnpm-workspace.yaml']['default.defaultSaveTarget']);
  assert(issues.catalog['pnpm-workspace.yaml']['frontend.jquery']);
  assert.equal(issues.catalog['pnpm-workspace.yaml']['frontend.jquery'].line, 16);
  assert(!issues.catalog['pnpm-workspace.yaml']['frontend.vue']);
  assert.equal(issues.catalogReferences['pnpm-workspace.yaml']['default.csstype'].line, 22);

  assert.deepEqual(counters, {
    ...baseCounters,
    catalog: 2,
    catalogReferences: 1,
    processed: 1,
    total: 1,
  });
});

test('Should treat unused and entries as packages in the legacy catalog map', async () => {
  const cwd = resolve('fixtures/dependencies/catalog-pnpm-legacy-reserved-keys');
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.catalog['pnpm-workspace.yaml']['default.unused']);
  assert.equal(issues.catalog['pnpm-workspace.yaml']['default.unused'].line, 6);
  assert(issues.catalog['pnpm-workspace.yaml']['default.entries']);
  assert.equal(issues.catalog['pnpm-workspace.yaml']['default.entries'].line, 7);
  assert(!issues.catalog['pnpm-workspace.yaml']['default.react']);

  assert.deepEqual(counters, {
    ...baseCounters,
    catalog: 2,
    processed: 1,
    total: 1,
  });
});
