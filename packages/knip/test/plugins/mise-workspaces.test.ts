import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import mise from '../../src/plugins/mise/index.ts';
import { join } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { createIsEnabledOptions } from '../helpers/plugin-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/mise-workspaces');

test('Resolve mise task directories and workspace-local configuration', async () => {
  const { issues, counters } = await main(await createOptions({ cwd }));

  assert.deepEqual(Object.keys(issues.devDependencies), ['package.json']);
  assert.deepEqual(Object.keys(issues.devDependencies['package.json']), ['asset-builder']);
  assert.deepEqual(Object.keys(issues.files).sort(), ['scripts/direct-entry.ts', 'scripts/package-entry.ts']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    devDependencies: 1,
    processed: 6,
    total: 6,
  });
});

test('Enable mise from the root directory only', async () => {
  const isEnabled = mise.isEnabled;
  assert(isEnabled);
  const options = createIsEnabledOptions(cwd);

  assert.equal(await isEnabled(options), true);
  assert.equal(await isEnabled({ ...options, cwd: join(cwd, 'packages/tools') }), false);
});
