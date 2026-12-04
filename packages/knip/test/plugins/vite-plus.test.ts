import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { join, toPosix } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/vite-plus');

test('Vite, vitest and vite-plus plugins are enabled with vite-plus dependency', async () => {
  const options = await createOptions({ cwd });
  const { enabledPlugins } = await main(options);

  assert.ok(enabledPlugins['.'].includes('vite'));
  assert.ok(enabledPlugins['.'].includes('vitest'));
  assert.ok(enabledPlugins['.'].includes('vite-plus'));
});

test('Resolve run.tasks, staged scripts, and pack entries from the vite-plus config', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(!('scripts/build-sprite.ts' in issues.files));
  assert(!('scripts/check-format.ts' in issues.files));
  assert(!('src/worker.ts' in issues.files));
  assert(!('src/dispatch.ts' in issues.files));

  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 9,
    total: 9,
  });
});

test('Resolve pack entries as production entries from the vite-plus config', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert(!('src/worker.ts' in issues.files));
  assert(!('src/dispatch.ts' in issues.files));

  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 1,
    files: 5,
    processed: 8,
    total: 8,
  });
});

test('Resolve inherited vite-plus pack entries from workspace cwd and pack.cwd deps in target workspace', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/plugins/vite-plus-pack-workspace') });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['packages/other/src/dispatch.ts']);
  assert('picocolors' in issues.dependencies['package.json']);
  assert(!issues.dependencies['packages/worker/package.json']);

  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 1,
    files: 1,
    processed: 4,
    total: 4,
  });
});

test('Evaluate inherited vite-plus pack config in development mode and honor positional entries', async t => {
  const dir = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-vite-plus-pack-mode-'))));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  mkdirSync(join(dir, 'node_modules/vite-plus'), { recursive: true });
  mkdirSync(join(dir, 'packages/lib/src'), { recursive: true });
  mkdirSync(join(dir, 'packages/explicit/src'), { recursive: true });
  writeFileSync(
    join(dir, 'node_modules/vite-plus/package.json'),
    JSON.stringify({
      name: 'vite-plus',
      version: '0.0.0',
      type: 'module',
      main: './index.js',
      bin: { vp: './index.js' },
    })
  );
  writeFileSync(join(dir, 'node_modules/vite-plus/index.js'), 'export const defineConfig = c => c;\n');
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({
      name: 'root',
      workspaces: ['packages/*'],
      scripts: { 'pack:lib': 'vp -C packages/lib pack' },
      devDependencies: { 'vite-plus': '*' },
    })
  );
  writeFileSync(
    join(dir, 'vite.config.ts'),
    `import { defineConfig } from 'vite-plus';\nexport default defineConfig(({ mode }) => ({ pack: { entry: mode === 'development' ? 'src/dev.ts' : 'src/prod.ts' } }));\n`
  );
  writeFileSync(join(dir, 'packages/lib/package.json'), JSON.stringify({ name: '@test/lib' }));
  writeFileSync(join(dir, 'packages/lib/src/dev.ts'), 'export const dev = true;\n');
  writeFileSync(join(dir, 'packages/lib/src/prod.ts'), 'export const prod = true;\n');
  writeFileSync(
    join(dir, 'packages/explicit/package.json'),
    JSON.stringify({ name: '@test/explicit', scripts: { build: 'vp pack src/explicit.ts' } })
  );
  writeFileSync(join(dir, 'packages/explicit/src/dev.ts'), 'export const dev = true;\n');
  writeFileSync(join(dir, 'packages/explicit/src/explicit.ts'), 'export const explicit = true;\n');

  const { issues } = await main(await createOptions({ cwd: dir }));
  assert.deepEqual(Object.keys(issues.files).sort(), ['packages/explicit/src/dev.ts', 'packages/lib/src/prod.ts']);
});

test('Pick up newly created pack.cwd directory and entry on warm cache', async t => {
  const dir = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-vite-plus-pack-cache-'))));
  const cacheLocation = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-vite-plus-pack-cache-loc-'))));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
    rmSync(cacheLocation, { recursive: true, force: true });
  });

  mkdirSync(join(dir, 'node_modules/vite-plus'), { recursive: true });
  writeFileSync(
    join(dir, 'node_modules/vite-plus/package.json'),
    JSON.stringify({ name: 'vite-plus', version: '0.0.0', type: 'module', main: './index.js' })
  );
  writeFileSync(join(dir, 'node_modules/vite-plus/index.js'), 'export const defineConfig = c => c;\n');
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'root', devDependencies: { 'vite-plus': '*' } }));
  writeFileSync(
    join(dir, 'vite.config.ts'),
    `import { defineConfig } from 'vite-plus';\nexport default defineConfig({ pack: { cwd: 'late', entry: 'src/entry.ts' } });\n`
  );

  const first = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(first.issues.files), []);

  mkdirSync(join(dir, 'late/src'), { recursive: true });
  writeFileSync(join(dir, 'late/src/entry.ts'), 'export const late = true;\n');

  const second = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(second.issues.files), []);
});

test('Parse boolean flags before positional vp pack entry and supersede local pack.entry', async t => {
  const dir = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-vite-plus-pack-flags-'))));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  mkdirSync(join(dir, 'node_modules/vite-plus'), { recursive: true });
  mkdirSync(join(dir, 'src'), { recursive: true });
  writeFileSync(
    join(dir, 'node_modules/vite-plus/package.json'),
    JSON.stringify({
      name: 'vite-plus',
      version: '0.0.0',
      type: 'module',
      main: './index.js',
      bin: { vp: './index.js' },
    })
  );
  writeFileSync(join(dir, 'node_modules/vite-plus/index.js'), 'export const defineConfig = c => c;\n');
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({
      name: 'root',
      scripts: { build: 'vp pack --minify src/entry.ts' },
      devDependencies: { 'vite-plus': '*' },
    })
  );
  writeFileSync(
    join(dir, 'vite.config.ts'),
    `import { defineConfig } from 'vite-plus';\nexport default defineConfig({ pack: { entry: 'src/superseded.ts' } });\n`
  );
  writeFileSync(join(dir, 'src/entry.ts'), 'export const entry = true;\n');
  writeFileSync(join(dir, 'src/superseded.ts'), 'export const superseded = true;\n');

  const { issues } = await main(await createOptions({ cwd: dir }));
  assert.deepEqual(Object.keys(issues.files), ['src/superseded.ts']);
});

test('Route root vp -C child pack positional entry to child workspace and supersede child pack.entry', async t => {
  const dir = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-vite-plus-pack-chdir-'))));
  const cacheLocation = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-vite-plus-pack-chdir-cache-'))));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
    rmSync(cacheLocation, { recursive: true, force: true });
  });

  mkdirSync(join(dir, 'node_modules/vite-plus'), { recursive: true });
  mkdirSync(join(dir, 'packages/web/src'), { recursive: true });
  writeFileSync(
    join(dir, 'node_modules/vite-plus/package.json'),
    JSON.stringify({
      name: 'vite-plus',
      version: '0.0.0',
      type: 'module',
      main: './index.js',
      bin: { vp: './index.js' },
    })
  );
  writeFileSync(join(dir, 'node_modules/vite-plus/index.js'), 'export const defineConfig = c => c;\n');
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({
      name: 'root',
      workspaces: ['packages/*'],
      scripts: { 'pack:web': 'vp -C packages/web pack --minify src/entry.ts' },
      devDependencies: { 'vite-plus': '*' },
    })
  );
  writeFileSync(join(dir, 'packages/web/package.json'), JSON.stringify({ name: '@test/web' }));
  writeFileSync(
    join(dir, 'packages/web/vite.config.ts'),
    `import { defineConfig } from 'vite-plus';\nexport default defineConfig({ pack: { entry: 'src/superseded.ts' } });\n`
  );
  writeFileSync(join(dir, 'packages/web/src/entry.ts'), 'export const entry = true;\n');
  writeFileSync(join(dir, 'packages/web/src/superseded.ts'), 'export const superseded = true;\n');

  const cold = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(cold.issues.files), ['packages/web/src/superseded.ts']);

  const warm = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(warm.issues.files), ['packages/web/src/superseded.ts']);
});

test('Route child vp -C ../.. pack override to root and preserve root --config mode args across workspaces', async t => {
  const dir = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-vite-plus-pack-root-'))));
  const cacheLocation = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-vite-plus-pack-root-cache-'))));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
    rmSync(cacheLocation, { recursive: true, force: true });
  });

  mkdirSync(join(dir, 'node_modules/vite-plus'), { recursive: true });
  mkdirSync(join(dir, 'src'), { recursive: true });
  mkdirSync(join(dir, 'packages/scripts'), { recursive: true });
  mkdirSync(join(dir, 'packages/web'), { recursive: true });
  writeFileSync(
    join(dir, 'node_modules/vite-plus/package.json'),
    JSON.stringify({
      name: 'vite-plus',
      version: '0.0.0',
      type: 'module',
      main: './index.js',
      bin: { vp: './index.js' },
    })
  );
  writeFileSync(join(dir, 'node_modules/vite-plus/index.js'), 'export const defineConfig = c => c;\n');
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({
      name: 'root',
      workspaces: ['packages/*'],
      scripts: { stage: 'pnpm -C packages/web exec vite build --config ../../vite.config.mjs --mode stage' },
      devDependencies: { 'vite-plus': '*' },
    })
  );
  writeFileSync(
    join(dir, 'vite.config.mjs'),
    `import { defineConfig } from 'vite-plus';\nexport default defineConfig(({ mode }) => ({ pack: { entry: 'src/superseded.ts' }, build: mode === 'stage' ? { rollupOptions: { input: 'packages/web/staged.ts' } } : {} }));\n`
  );
  writeFileSync(join(dir, 'src/entry.ts'), 'export const entry = true;\n');
  writeFileSync(join(dir, 'src/superseded.ts'), 'export const superseded = true;\n');
  writeFileSync(join(dir, 'packages/web/package.json'), JSON.stringify({ name: '@test/web' }));
  writeFileSync(join(dir, 'packages/web/staged.ts'), 'export const staged = true;\n');
  writeFileSync(
    join(dir, 'packages/scripts/package.json'),
    JSON.stringify({ name: '@test/scripts', scripts: { pack: 'vp -C ../.. pack --minify src/entry.ts' } })
  );

  const cold = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(cold.issues.files), ['src/superseded.ts']);

  const warm = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(warm.issues.files), ['src/superseded.ts']);
});
