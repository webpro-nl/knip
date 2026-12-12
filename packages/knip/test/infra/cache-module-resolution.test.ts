import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { join } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';
import { createOptions } from '../helpers/create-options.ts';

test('Invalidates cached file resolutions when a new file shadows the previous target', async t => {
  const cwd = await copyFixture('fixtures/infra/cache-module-resolution');
  const cacheLocation = mkdtempSync(join(tmpdir(), 'knip-cache-'));
  t.after(() => {
    rmSync(cwd, { recursive: true, force: true });
    rmSync(cacheLocation, { recursive: true, force: true });
  });

  const run = async (cache = true) =>
    main(await createOptions({ cwd, args: { cache, 'cache-location': cacheLocation } }));

  const cold = await run();
  assert.deepEqual(cold.counters, { ...baseCounters, processed: 2, total: 2 });

  writeFileSync(join(cwd, 'src/util.js'), 'export const value = 2;\n');

  const warm = await run();
  assert.deepEqual(warm.counters, { ...baseCounters, files: 1, processed: 3, total: 3 });
  assert.deepEqual(Object.keys(warm.issues.files), ['src/util/index.js']);
  assert.deepEqual(warm, await run(false));
});

test(
  'Invalidates cached file resolutions when a symlink target changes',
  { skip: process.platform === 'win32' },
  async t => {
    const cwd = await copyFixture('fixtures/infra/cache-module-resolution-symlink');
    const cacheLocation = mkdtempSync(join(tmpdir(), 'knip-cache-'));
    t.after(() => {
      rmSync(cwd, { recursive: true, force: true });
      rmSync(cacheLocation, { recursive: true, force: true });
    });

    const linkPath = join(cwd, 'src/link.js');
    symlinkSync('./first.js', linkPath);

    const run = async (cache = true) =>
      main(await createOptions({ cwd, args: { cache, 'cache-location': cacheLocation } }));

    const cold = await run();
    assert.deepEqual(cold.counters, { ...baseCounters, files: 1, processed: 3, total: 3 });
    assert.deepEqual(Object.keys(cold.issues.files), ['src/second.js']);

    unlinkSync(linkPath);
    symlinkSync('./second.js', linkPath);

    const warm = await run();
    assert.deepEqual(warm.counters, { ...baseCounters, files: 1, exports: 1, processed: 3, total: 3 });
    assert.deepEqual(Object.keys(warm.issues.files), ['src/first.js']);
    assert.deepEqual(Object.keys(warm.issues.exports['src/second.js']), ['unusedExport']);
    assert.deepEqual(warm, await run(false));
  }
);
