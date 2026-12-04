import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { unload } from '../../src/util/loader.ts';
import { join, toPosix } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/vite-ssr');

const createTempViteProject = (t: test.TestContext, prefix: string, scripts: Record<string, string> = {}) => {
  const dir = toPosix(realpathSync(mkdtempSync(join(tmpdir(), prefix))));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'node_modules/vite'), { recursive: true });
  writeFileSync(join(dir, 'node_modules/vite/package.json'), JSON.stringify({ name: 'vite', version: '0.0.0' }));
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({
      name: prefix,
      scripts,
      devDependencies: { vite: '*' },
    })
  );
  return dir;
};

test('Resolve Vite build.ssr and --ssr CLI entries', async () => {
  for (const isProduction of [false, true]) {
    const options = await createOptions({ cwd, isProduction });
    const { issues, counters } = await main(options);

    assert.deepEqual(Object.keys(issues.files).sort(), [
      'entry-server.ts',
      'modes/first/b.ts',
      'modes/second/a.ts',
      'server.ts',
    ]);

    assert.deepEqual(counters, {
      ...baseCounters,
      files: 4,
      processed: isProduction ? 12 : 17,
      total: isProduction ? 12 : 17,
    });
  }
});

test('Re-evaluate Vite --ssr root on warm cache when a higher-priority config is added', async t => {
  const dir = createTempViteProject(t, 'knip-vite-ssr-cache-', { build: 'vite build --ssr entry.ts' });
  const cacheLocation = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-vite-ssr-cache-loc-'))));
  t.after(() => rmSync(cacheLocation, { recursive: true, force: true }));

  mkdirSync(join(dir, 'old'), { recursive: true });
  mkdirSync(join(dir, 'new'), { recursive: true });
  writeFileSync(join(dir, 'vite.config.ts'), `export default { root: 'old' };\n`);
  writeFileSync(join(dir, 'old/entry.ts'), 'export const oldEntry = true;\n');
  writeFileSync(join(dir, 'new/entry.ts'), 'export const newEntry = true;\n');

  const first = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(first.issues.files), ['new/entry.ts']);

  writeFileSync(join(dir, 'vite.config.js'), `export default { root: 'new' };\n`);

  const second = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(second.issues.files), ['old/entry.ts']);
});

test('Re-evaluate Vite build.ssr on warm cache when a higher-priority config is removed', async t => {
  const dir = createTempViteProject(t, 'knip-vite-ssr-cache-rm-', { build: 'vite build --mode stage' });
  const cacheLocation = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-vite-ssr-cache-rm-loc-'))));
  t.after(() => rmSync(cacheLocation, { recursive: true, force: true }));

  writeFileSync(join(dir, 'vite.config.js'), `export default {};\n`);
  writeFileSync(
    join(dir, 'vite.config.ts'),
    `export default ({ mode }: { mode: string }) => (mode === 'stage' ? { build: { ssr: 'first.ts' } } : {});\n`
  );
  writeFileSync(join(dir, 'first.ts'), 'export const first = true;\n');

  const first = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(first.issues.files), ['first.ts']);

  rmSync(join(dir, 'vite.config.js'));

  const second = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(second.issues.files), []);
});

test('Pair build.ssr roots with isSsrBuild when commands share a mode', async t => {
  const dir = createTempViteProject(t, 'knip-vite-ssr-shared-mode-', {
    'build:a': 'vite build a -c vite.config.mjs --mode stage',
    'build:b': 'vite build b -c vite.config.mjs --mode stage --ssr cli.ts',
  });

  mkdirSync(join(dir, 'a'), { recursive: true });
  mkdirSync(join(dir, 'b'), { recursive: true });
  writeFileSync(
    join(dir, 'vite.config.mjs'),
    `export default ({ isSsrBuild }) => ({ build: { ssr: isSsrBuild ? 'server.ts' : 'regular.ts' } });\n`
  );
  writeFileSync(join(dir, 'a/regular.ts'), 'export const aRegular = true;\n');
  writeFileSync(join(dir, 'a/server.ts'), 'export const aServer = true;\n');
  writeFileSync(join(dir, 'b/regular.ts'), 'export const bRegular = true;\n');
  writeFileSync(join(dir, 'b/server.ts'), 'export const bServer = true;\n');
  writeFileSync(join(dir, 'b/cli.ts'), 'export const bCli = true;\n');

  const { issues } = await main(await createOptions({ cwd: dir }));
  assert.deepEqual(Object.keys(issues.files).sort(), ['a/server.ts', 'b/regular.ts', 'b/server.ts']);
});

test('Resolve positional Vite root for build.lib.entry discovered via CLI', async t => {
  const dir = createTempViteProject(t, 'knip-vite-positional-lib-', {
    build: 'vite build site',
  });

  mkdirSync(join(dir, 'site'), { recursive: true });
  writeFileSync(join(dir, 'site/vite.config.mjs'), `export default { build: { lib: { entry: './widget.ts' } } };\n`);
  writeFileSync(join(dir, 'site/widget.ts'), 'export const siteWidget = true;\n');
  writeFileSync(join(dir, 'widget.ts'), 'export const rootWidget = true;\n');

  const { issues } = await main(await createOptions({ cwd: dir }));
  assert.deepEqual(Object.keys(issues.files), ['widget.ts']);
});

test('Resolve Vite --ssr entry from workflow-only run step with function config and warm cache root edits', async t => {
  const dir = createTempViteProject(t, 'knip-vite-ssr-workflow-');
  const cacheLocation = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-vite-ssr-workflow-cache-loc-'))));
  t.after(() => rmSync(cacheLocation, { recursive: true, force: true }));

  mkdirSync(join(dir, '.github/workflows'), { recursive: true });
  mkdirSync(join(dir, 'site'), { recursive: true });
  mkdirSync(join(dir, 'next'), { recursive: true });
  writeFileSync(
    join(dir, '.github/workflows/build.yml'),
    `name: Build\non: push\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npx vite build --ssr render.ts\n`
  );
  const configPath = join(dir, 'vite.config.mjs');
  writeFileSync(configPath, `export default () => ({ root: 'site' });\n`);
  writeFileSync(join(dir, 'site/render.ts'), 'export const siteRender = true;\n');
  writeFileSync(join(dir, 'next/render.ts'), 'export const nextRender = true;\n');

  const first = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(first.issues.files), ['next/render.ts']);

  writeFileSync(configPath, `export default { root: 'next' };\n`);
  unload([configPath]);

  const second = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(second.issues.files), ['site/render.ts']);
});

test('Keep rollupOptions.input anchored to workspace root and ignore build.ssr when bare --ssr overrides it', async t => {
  const dir = createTempViteProject(t, 'knip-vite-ssr-bare-override-', {
    build: 'vite build site -c site/vite.config.mjs --ssr',
  });

  mkdirSync(join(dir, 'site'), { recursive: true });
  writeFileSync(
    join(dir, 'site/vite.config.mjs'),
    `export default { build: { ssr: 'superseded.ts', rollupOptions: { input: 'choice.ts' } } };\n`
  );
  writeFileSync(join(dir, 'choice.ts'), 'export const rootChoice = true;\n');
  writeFileSync(join(dir, 'site/superseded.ts'), 'export const superseded = true;\n');

  const { issues } = await main(await createOptions({ cwd: dir }));
  assert.deepEqual(Object.keys(issues.files), ['site/superseded.ts']);
});

test('Route workflow-only Vite --ssr command to workspace owning working-directory across cold and warm cache', async t => {
  const dir = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-vite-ssr-ws-workflow-'))));
  const cacheLocation = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-vite-ssr-ws-workflow-cache-'))));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
    rmSync(cacheLocation, { recursive: true, force: true });
  });

  mkdirSync(join(dir, '.github/workflows'), { recursive: true });
  mkdirSync(join(dir, 'packages/web/node_modules/vite'), { recursive: true });
  mkdirSync(join(dir, 'packages/web/site'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'root', workspaces: ['packages/*'] }));
  writeFileSync(
    join(dir, 'packages/web/node_modules/vite/package.json'),
    JSON.stringify({ name: 'vite', version: '0.0.0' })
  );
  writeFileSync(
    join(dir, 'packages/web/package.json'),
    JSON.stringify({ name: '@test/web', devDependencies: { vite: '*' } })
  );
  writeFileSync(join(dir, 'packages/web/vite.config.mjs'), `export default () => ({ root: 'site' });\n`);
  writeFileSync(join(dir, 'packages/web/site/render.ts'), 'export const render = true;\n');
  writeFileSync(
    join(dir, '.github/workflows/build.yml'),
    `name: Build\non: push\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - working-directory: packages/web\n        run: npx vite build --ssr render.ts\n`
  );

  const cold = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(cold.issues.files), []);

  const warm = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(warm.issues.files), []);
});

test('Route child vite build --ssr override to root and preserve root --config mode args across workspaces', async t => {
  const dir = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-vite-ssr-child-to-root-'))));
  const cacheLocation = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-vite-ssr-child-to-root-cache-'))));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
    rmSync(cacheLocation, { recursive: true, force: true });
  });

  mkdirSync(join(dir, 'node_modules/vite'), { recursive: true });
  mkdirSync(join(dir, 'packages/scripts'), { recursive: true });
  mkdirSync(join(dir, 'packages/web'), { recursive: true });
  writeFileSync(join(dir, 'node_modules/vite/package.json'), JSON.stringify({ name: 'vite', version: '0.0.0' }));
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({
      name: 'root',
      workspaces: ['packages/*'],
      scripts: { stage: 'pnpm -C packages/web exec vite build --config ../../vite.config.mjs --mode stage' },
      devDependencies: { vite: '*' },
    })
  );
  writeFileSync(
    join(dir, 'vite.config.mjs'),
    `export default ({ mode }) => (mode === 'stage' ? { build: { rollupOptions: { input: 'packages/web/staged.ts' } } } : { build: { ssr: 'superseded.ts' } });\n`
  );
  writeFileSync(join(dir, 'render.ts'), 'export const render = true;\n');
  writeFileSync(join(dir, 'superseded.ts'), 'export const superseded = true;\n');
  writeFileSync(join(dir, 'packages/web/package.json'), JSON.stringify({ name: '@test/web' }));
  writeFileSync(join(dir, 'packages/web/staged.ts'), 'export const staged = true;\n');
  writeFileSync(
    join(dir, 'packages/scripts/package.json'),
    JSON.stringify({ name: '@test/scripts', scripts: { build: 'pnpm -C ../.. exec vite build --ssr render.ts' } })
  );

  const cold = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(cold.issues.files), ['superseded.ts']);

  const warm = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(warm.issues.files), ['superseded.ts']);
});
