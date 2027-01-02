import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/types/include-exports-used-in-signatures');

test('Keep exports in signatures of used exports by default', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.types['packages/app/values.ts']['Detail']);

  assert.deepEqual(counters, {
    ...baseCounters,
    types: 1,
    processed: 10,
    total: 10,
  });
});

test('Report exports in signatures per workspace and protect files imported from other workspaces', async () => {
  const options = await createOptions({ cwd, args: { config: 'knip.app-core.json' } });
  const { issues, counters } = await main(options);

  assert(issues.types['packages/app/values.ts']['ClientOptions']);
  assert(issues.types['packages/app/values.ts']['Mode']);
  assert(issues.types['packages/app/values.ts']['Detail']);
  assert(issues.exports['packages/app/values.ts']['Service']);
  assert(issues.exports['packages/app/values.ts']['DEFAULTS']);
  assert(issues.types['packages/app/nested.ts']['NestedOptions']);
  assert(issues.types['packages/core/local.ts']['LocalOption']);

  assert(!issues.types['packages/core/module.ts']);
  assert(!issues.types['packages/core/part.ts']);
  assert(!issues.types['packages/lib/module.ts']);

  assert.deepEqual(counters, {
    ...baseCounters,
    exports: 2,
    types: 5,
    processed: 10,
    total: 10,
  });
});

test('Apply root includeExportsUsedInSignatures to private workspaces only and protect files imported by published workspaces', async () => {
  const options = await createOptions({ cwd, args: { config: 'knip.root.json' } });
  const { issues, counters } = await main(options);

  assert(issues.types['packages/app/values.ts']['ClientOptions']);
  assert(issues.types['packages/core/local.ts']['LocalOption']);
  assert(!issues.types['packages/core/module.ts']);
  assert(!issues.types['packages/core/part.ts']);
  assert(!issues.types['packages/lib/module.ts']);

  assert.deepEqual(counters, {
    ...baseCounters,
    exports: 2,
    types: 5,
    processed: 10,
    total: 10,
  });
});

test('Respect workspace includeExportsUsedInSignatures on non-private workspaces', async () => {
  const options = await createOptions({ cwd, args: { config: 'knip.all.json' } });
  const { issues, counters } = await main(options);

  assert(issues.types['packages/core/module.ts']['ModuleConfig']);
  assert(issues.types['packages/core/part.ts']['PartSpec']);
  assert(issues.types['packages/lib/module.ts']['ComputeOptions']);

  assert.deepEqual(counters, {
    ...baseCounters,
    exports: 2,
    types: 8,
    processed: 10,
    total: 10,
  });
});

test('Override root includeExportsUsedInSignatures per workspace', async () => {
  const options = await createOptions({ cwd, args: { config: 'knip.root-app-off.json' } });
  const { issues, counters } = await main(options);

  assert(!issues.types['packages/app/values.ts']?.['ClientOptions']);
  assert(issues.types['packages/app/values.ts']['Detail']);
  assert(issues.types['packages/core/local.ts']['LocalOption']);
  assert(!issues.types['packages/core/module.ts']);
  assert(!issues.types['packages/core/part.ts']);

  assert.deepEqual(counters, {
    ...baseCounters,
    types: 2,
    processed: 10,
    total: 10,
  });
});

test('Disable includeExportsUsedInSignatures in strict mode with --workspace', async () => {
  const options = await createOptions({
    cwd,
    args: { config: 'knip.app-core.json' },
    workspace: 'packages/core',
    isStrict: true,
  });
  const { issues, counters } = await main(options);

  assert(!issues.types['packages/core/module.ts']);
  assert(!issues.types['packages/core/part.ts']);
  assert(!issues.types['packages/core/local.ts']);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 5,
    total: 5,
  });
});

test('Keep includeExportsUsedInSignatures active in production mode and suppress tag hints on reported signature types', async () => {
  const defaultProd = await main(await createOptions({ cwd, isProduction: true }));
  assert.equal(defaultProd.tagHints.size, 1);

  const options = await createOptions({ cwd, args: { config: 'knip.app-core.json' }, isProduction: true });
  const { issues, counters, tagHints } = await main(options);

  assert(issues.types['packages/app/values.ts']['ClientOptions']);
  assert(!issues.types['packages/app/nested.ts']?.['NestedOptions']);
  assert.equal(tagHints.size, 0);

  assert.deepEqual(counters, {
    ...baseCounters,
    exports: 2,
    types: 4,
    processed: 10,
    total: 10,
  });
});

test('Keep includeExportsUsedInSignatures active when filtering by --workspace', async () => {
  const options = await createOptions({ cwd, args: { config: 'knip.app-core.json' }, workspace: 'packages/app' });
  const { issues, counters } = await main(options);

  assert(issues.types['packages/app/values.ts']['ClientOptions']);
  assert(issues.types['packages/app/values.ts']['Mode']);
  assert(issues.exports['packages/app/values.ts']['Service']);
  assert(issues.exports['packages/app/values.ts']['DEFAULTS']);
  assert(issues.types['packages/app/nested.ts']['NestedOptions']);

  assert.deepEqual(counters, {
    ...baseCounters,
    exports: 2,
    types: 4,
    processed: 3,
    total: 3,
  });
});

test('Respect ignoreExportsUsedInFile alongside includeExportsUsedInSignatures', async () => {
  const options = await createOptions({ cwd, args: { config: 'knip.used-in-file.json' } });
  const { issues, counters } = await main(options);

  assert(issues.types['packages/app/values.ts']['Mode']);
  assert(issues.exports['packages/app/values.ts']['Service']);
  assert(issues.exports['packages/app/values.ts']['DEFAULTS']);

  assert.deepEqual(counters, {
    ...baseCounters,
    exports: 2,
    types: 1,
    processed: 10,
    total: 10,
  });
});
