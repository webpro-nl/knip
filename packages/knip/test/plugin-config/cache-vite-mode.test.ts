import assert from 'node:assert/strict';
import { readFile, rm, writeFile } from 'node:fs/promises';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { join } from '../../src/util/path.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';
import { createOptions } from '../helpers/create-options.ts';

test('Refresh cached Vite config inputs when a package script changes mode', async t => {
  const cwd = await copyFixture('fixtures/plugins/vite');
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const manifestPath = join(cwd, 'package.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const run = async () => main(await createOptions({ cwd, args: { cache: true } }));

  manifest.scripts['build:profile'] = 'vite build -m staging';
  await writeFile(manifestPath, JSON.stringify(manifest));
  assert.deepEqual(Object.keys((await run()).issues.dependencies['package.json']), ['shared-state']);
  assert.deepEqual(Object.keys((await run()).issues.dependencies['package.json']), ['shared-state']);

  manifest.scripts['build:profile'] = 'vite build -m profile';
  await writeFile(manifestPath, JSON.stringify(manifest));
  assert.deepEqual(Object.keys((await run()).issues.dependencies), []);
});
