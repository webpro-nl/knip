import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/sanity');

test('Find dependencies with the Sanity plugin', async () => {
  const options = await createOptions({ cwd });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 4,
    total: 4,
  });
});

test('Find dependencies with the Sanity plugin (production)', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert(issues.dependencies['package.json']['@sanity/blueprints']);

  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 1,
    processed: 2,
    total: 2,
  });
});

test('Replace the default Sanity entries with an entry override', async () => {
  const options = await createOptions({ cwd, args: { config: resolve('fixtures/plugins/sanity/overrides.json') } });
  const { issues, counters } = await main(options);

  assert(issues.files['sanity.blueprint.ts']);
  assert(issues.dependencies['package.json']['@sanity/blueprints']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    dependencies: 1,
    processed: 4,
    total: 4,
  });
});
