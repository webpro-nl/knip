import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { join } from '../../src/util/path.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';
import { resolveConfigInputs } from '../helpers/resolve-config-inputs.ts';

const cwd = resolve('fixtures/plugins/unbuild');

test('Find dependencies with the unbuild plugin', async () => {
  const options = await createOptions({ cwd });
  const { counters, hasConfigLoadErrors, issues } = await main(options);

  assert.equal(hasConfigLoadErrors, false);
  assert.deepEqual(Object.keys(issues.files).sort(), [
    'src/package/components/button.demo.ts',
    'src/theme/colors.stories.ts',
  ]);
  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    processed: 11,
    total: 11,
  });
});

test('Find dependencies of files in mkdist directories with the unbuild plugin (production)', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { counters } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    processed: 8,
    total: 9,
  });
});

test('Read the same unbuild entries from literals as from the loaded config', async t => {
  process.env.KNIP_TEST_UNBUILD_VERSION = '1.0.0';
  t.after(() => {
    process.env.KNIP_TEST_UNBUILD_VERSION = '';
  });

  const { fromAST, fromLoad } = await resolveConfigInputs('unbuild', cwd, join(cwd, 'build.config.ts'));

  assert.deepEqual(
    fromLoad?.map(input => input.specifier),
    [
      './src/index',
      'src/cli.ts',
      'src/package/components/**',
      '!src/package/components/**/*.demo.ts',
      'src/theme/**/*.ts',
      '!src/theme/**/*.stories.ts',
      'src/runtime/**',
      './src/assets/',
    ]
  );
  assert.deepEqual(fromAST, { inputs: fromLoad, isLoadConfig: false });
});
