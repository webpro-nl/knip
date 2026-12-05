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
  assert('src/app.config.js' in issues.files);

  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 1,
    files: 1,
    processed: 4,
    total: 4,
  });
});
