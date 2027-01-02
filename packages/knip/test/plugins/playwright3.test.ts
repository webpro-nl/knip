import assert from 'node:assert/strict';
import { rename, rm } from 'node:fs/promises';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { join } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/playwright3');

test('Find dependencies with the Playwright plugin', async () => {
  const options = await createOptions({ cwd });
  const { counters, issues } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    devDependencies: 1,
    files: 4,
    processed: 18,
    total: 18,
  });
  assert.deepEqual(Object.keys(issues.devDependencies['package.json']), ['playwright']);
  assert.deepEqual(Object.keys(issues.files).sort(), [
    'e2e/support/leftover.css',
    'e2e/tests/login.spec.ts',
    'launch.mjs',
    'tests/cart/stale.e2e.ts',
  ]);
});

test('Recheck local Playwright hooks when the config is cached', async t => {
  const cwd = await copyFixture('fixtures/plugins/playwright3');
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const run = async () => {
    const { issues } = await main(await createOptions({ cwd, args: { cache: true } }));
    return Object.keys(issues.devDependencies['package.json'] ?? {});
  };

  const dir = join(cwd, 'e2e/playwright/setup');
  const moved = join(cwd, 'e2e/playwright/previous');
  assert.deepEqual(await run(), ['playwright']);
  await rename(dir, moved);
  assert.deepEqual(await run(), []);
  await rename(moved, dir);
  assert.deepEqual(await run(), ['playwright']);
});
