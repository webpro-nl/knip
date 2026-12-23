import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/wxt');

test('Find configured entrypoints, app config and modules with the wxt plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.dependencies['package.json']['unused-module']);
  assert.deepEqual(Object.keys(issues.files).sort(), ['public/dev-only.js', 'src/app.config.js']);

  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 1,
    files: 2,
    processed: 8,
    total: 8,
  });
});

test('Find dependencies with the wxt plugin (--config and -c)', async () => {
  const cwd = resolve('fixtures/plugins/wxt-config-arg');
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.deepEqual(issues.files, {});
  assert.deepEqual(issues.dependencies, {});

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 2,
    total: 2,
  });
});
