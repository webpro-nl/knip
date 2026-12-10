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
  assert.deepEqual(Object.keys(issues.files), ['src/theme/colors.stories.ts']);
  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    processed: 8,
    total: 8,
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
      'src/theme/**/*.ts',
      '!src/theme/**/*.stories.ts',
      'src/runtime/**',
    ]
  );
  assert.deepEqual(fromAST, { inputs: fromLoad, isLoadConfig: false });
});
