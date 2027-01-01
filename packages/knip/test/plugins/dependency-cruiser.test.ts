import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { join } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolveConfigInputs } from '../helpers/resolve-config-inputs.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/dependency-cruiser');

test('Find dependencies with the dependency-cruiser plugin', async () => {
  const options = await createOptions({ cwd });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 4,
    total: 4,
  });
});

const extendsCwd = resolve('fixtures/plugins/dependency-cruiser-extends');

test('Read extends and parser from dependency-cruiser configs', async () => {
  const options = await createOptions({ cwd: extendsCwd });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 2,
    total: 2,
  });
});

test('Read the same dependency-cruiser inputs from literals as from the loaded config', async () => {
  const configFilePath = join(extendsCwd, '.dependency-cruiser.ts');
  const { fromAST, fromLoad } = await resolveConfigInputs('dependency-cruiser', extendsCwd, configFilePath);

  assert.equal(fromLoad?.length, 3);
  assert.deepEqual(fromAST, { inputs: fromLoad, isLoadConfig: false });
});
