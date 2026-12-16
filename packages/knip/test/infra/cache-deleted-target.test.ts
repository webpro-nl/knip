import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { join } from '../../src/util/path.ts';
import { createOptions } from '../helpers/create-options.ts';

test('Cached importers are re-analyzed when a resolved target is deleted', async t => {
  const cwd = mkdtempSync(join(tmpdir(), 'knip-cache-deleted-target-'));
  const cacheLocation = mkdtempSync(join(tmpdir(), 'knip-cache-'));
  t.after(() => {
    rmSync(cwd, { recursive: true, force: true });
    rmSync(cacheLocation, { recursive: true, force: true });
  });

  writeFileSync(join(cwd, 'package.json'), JSON.stringify({ name: 'k-test', private: true, main: 'src/index.ts' }));
  mkdirSync(join(cwd, 'src/util'), { recursive: true });
  writeFileSync(join(cwd, 'src/index.ts'), "import { v } from './util';\nconsole.log(v);\n");
  writeFileSync(join(cwd, 'src/util.ts'), 'export const v = 1;\n');
  writeFileSync(join(cwd, 'src/util/index.ts'), 'export const v = 2;\n');

  const run = async () => main(await createOptions({ cwd, args: { cache: true, 'cache-location': cacheLocation } }));

  // Warm the cache: `./util` resolves to `src/util.ts`, so the index file is unused.
  assert.deepEqual(Object.keys((await run()).issues.files), ['src/util/index.ts']);

  // Deleting the shadowing file makes `src/util/index.ts` live again. The importing file
  // is unchanged, but its cached resolution points at a file that no longer exists.
  rmSync(join(cwd, 'src/util.ts'));
  assert.deepEqual((await run()).issues.files, {});

  // Moving it back is the same case in reverse.
  writeFileSync(join(cwd, 'src/util.ts'), 'export const v = 1;\n');
  rmSync(join(cwd, 'src/util/index.ts'));
  assert.deepEqual((await run()).issues.files, {});
});
