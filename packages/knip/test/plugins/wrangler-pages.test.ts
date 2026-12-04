import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { join, toPosix } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/wrangler-pages');

const createTempWranglerProject = (t: test.TestContext, prefix: string, scripts: Record<string, string> = {}) => {
  const dir = toPosix(realpathSync(mkdtempSync(join(tmpdir(), prefix))));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'node_modules/wrangler'), { recursive: true });
  writeFileSync(
    join(dir, 'node_modules/wrangler/package.json'),
    JSON.stringify({ name: 'wrangler', version: '0.0.0' })
  );
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({
      name: prefix,
      scripts,
      devDependencies: { wrangler: '*' },
    })
  );
  return dir;
};

test('Find Cloudflare Pages functions and _worker.js entries with the wrangler plugin', async () => {
  for (const isProduction of [false, true]) {
    const options = await createOptions({ cwd, isProduction });
    const { issues, counters } = await main(options);

    assert.deepEqual(Object.keys(issues.files).sort(), [
      'advanced-dir/functions/ignored.ts',
      'advanced/functions/ignored.ts',
      'cli-advanced/functions/ignored.ts',
      'cli-only/functions/helper.ts',
      'functions/helper.ts',
      'functions/reexport-type.ts',
      'functions/types.ts',
      'worker/functions/unused.ts',
    ]);

    assert.deepEqual(counters, {
      ...baseCounters,
      files: 8,
      processed: 17,
      total: 17,
    });
  }
});

test('Re-scan Pages functions handlers on warm cache when exports move between files', async t => {
  const dir = createTempWranglerProject(t, 'knip-wrangler-pages-cache-');
  const cacheLocation = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-wrangler-pages-cache-loc-'))));
  t.after(() => rmSync(cacheLocation, { recursive: true, force: true }));

  mkdirSync(join(dir, 'functions'), { recursive: true });
  writeFileSync(join(dir, 'wrangler.toml'), `name = "app"\npages_build_output_dir = "public"\n`);
  writeFileSync(join(dir, 'functions/old.ts'), `export const onRequest = () => new Response('old');\n`);
  writeFileSync(join(dir, 'functions/new.ts'), `export const helper = () => 'new';\n`);

  const first = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(first.issues.files), ['functions/new.ts']);

  writeFileSync(join(dir, 'functions/old.ts'), `export const helper = () => 'old';\n`);
  writeFileSync(join(dir, 'functions/new.ts'), `export const onRequest = () => new Response('new');\n`);

  const second = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(second.issues.files), ['functions/old.ts']);
});

test('Respect CLI output directory and --script-path overrides in wrangler pages dev', async t => {
  const dirOverride = createTempWranglerProject(t, 'knip-wrangler-dir-override-', {
    dev: 'wrangler pages dev public',
  });
  mkdirSync(join(dirOverride, 'public'), { recursive: true });
  mkdirSync(join(dirOverride, 'functions'), { recursive: true });
  writeFileSync(join(dirOverride, 'wrangler.toml'), `name = "app"\npages_build_output_dir = "dist"\n`);
  writeFileSync(join(dirOverride, 'public/_worker.js'), `export default { fetch: () => new Response('ok') };\n`);
  writeFileSync(join(dirOverride, 'functions/ping.ts'), `export const onRequest = () => new Response('ping');\n`);

  const res1 = await main(await createOptions({ cwd: dirOverride }));
  assert.deepEqual(Object.keys(res1.issues.files), ['functions/ping.ts']);

  const scriptOverride = createTempWranglerProject(t, 'knip-wrangler-script-path-', {
    dev: 'wrangler pages dev dist --script-path worker.js',
  });
  mkdirSync(join(scriptOverride, 'dist'), { recursive: true });
  mkdirSync(join(scriptOverride, 'functions'), { recursive: true });
  writeFileSync(join(scriptOverride, 'wrangler.toml'), `name = "app"\npages_build_output_dir = "dist"\n`);
  writeFileSync(join(scriptOverride, 'dist/worker.js'), `export default { fetch: () => new Response('ok') };\n`);
  writeFileSync(join(scriptOverride, 'functions/ping.ts'), `export const onRequest = () => new Response('ping');\n`);

  const res2 = await main(await createOptions({ cwd: scriptOverride }));
  assert.deepEqual(Object.keys(res2.issues.files), ['functions/ping.ts']);
});

test('Resolve handlers from wrangler pages functions build without config', async t => {
  const dir = createTempWranglerProject(t, 'knip-wrangler-functions-build-', {
    build: 'wrangler pages functions build functions --outfile worker.mjs',
  });
  mkdirSync(join(dir, 'functions'), { recursive: true });
  writeFileSync(join(dir, 'functions/ping.ts'), `export const onRequest = () => new Response('ping');\n`);
  writeFileSync(join(dir, 'functions/helper.ts'), `export const helper = () => 'unused';\n`);

  const { issues } = await main(await createOptions({ cwd: dir }));
  assert.deepEqual(Object.keys(issues.files), ['functions/helper.ts']);
});

test('Resolve Pages functions from workflow-only wrangler pages deploy step across warm cache', async t => {
  const dir = createTempWranglerProject(t, 'knip-wrangler-pages-workflow-');
  const cacheLocation = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-wrangler-workflow-cache-loc-'))));
  t.after(() => rmSync(cacheLocation, { recursive: true, force: true }));

  mkdirSync(join(dir, '.github/workflows'), { recursive: true });
  mkdirSync(join(dir, 'functions'), { recursive: true });
  writeFileSync(
    join(dir, '.github/workflows/deploy.yml'),
    `name: Deploy\non: push\njobs:\n  deploy:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npx wrangler pages deploy public\n`
  );
  writeFileSync(join(dir, 'functions/old.ts'), `export const onRequest = () => new Response('old');\n`);
  writeFileSync(join(dir, 'functions/new.ts'), `export const helper = () => 'new';\n`);

  const first = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(first.issues.files), ['functions/new.ts']);

  writeFileSync(join(dir, 'functions/old.ts'), `export const helper = () => 'old';\n`);
  writeFileSync(join(dir, 'functions/new.ts'), `export const onRequest = () => new Response('new');\n`);

  const second = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(second.issues.files), ['functions/old.ts']);
});

test('Respect workflow-only wrangler pages dev directory override over wrangler.toml', async t => {
  const dir = createTempWranglerProject(t, 'knip-wrangler-workflow-override-');
  mkdirSync(join(dir, '.github/workflows'), { recursive: true });
  mkdirSync(join(dir, 'public'), { recursive: true });
  mkdirSync(join(dir, 'functions'), { recursive: true });
  writeFileSync(join(dir, 'wrangler.toml'), `name = "app"\npages_build_output_dir = "dist"\n`);
  writeFileSync(join(dir, 'public/_worker.js'), `export default { fetch: () => new Response('ok') };\n`);
  writeFileSync(join(dir, 'functions/ping.ts'), `export const onRequest = () => new Response('ping');\n`);
  writeFileSync(
    join(dir, '.github/workflows/dev.yml'),
    `name: Dev\non: push\njobs:\n  dev:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npx wrangler pages dev public\n`
  );

  const { issues } = await main(await createOptions({ cwd: dir }));
  assert.deepEqual(Object.keys(issues.files), ['functions/ping.ts']);
});

test('Route workflow-only wrangler pages deploy command to workspace owning working-directory across cold and warm cache', async t => {
  const dir = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-wrangler-ws-workflow-'))));
  const cacheLocation = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-wrangler-ws-workflow-cache-'))));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
    rmSync(cacheLocation, { recursive: true, force: true });
  });

  mkdirSync(join(dir, '.github/workflows'), { recursive: true });
  mkdirSync(join(dir, 'packages/web/node_modules/wrangler'), { recursive: true });
  mkdirSync(join(dir, 'packages/web/functions'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'root', workspaces: ['packages/*'] }));
  writeFileSync(
    join(dir, 'packages/web/node_modules/wrangler/package.json'),
    JSON.stringify({ name: 'wrangler', version: '0.0.0' })
  );
  writeFileSync(
    join(dir, 'packages/web/package.json'),
    JSON.stringify({ name: '@test/web', devDependencies: { wrangler: '*' } })
  );
  writeFileSync(join(dir, 'packages/web/functions/foo.ts'), `export const onRequest = () => new Response('foo');\n`);
  writeFileSync(join(dir, 'packages/web/functions/helper.ts'), `export const helper = () => 'unused';\n`);
  writeFileSync(
    join(dir, '.github/workflows/deploy.yml'),
    `name: Deploy\non: push\njobs:\n  deploy:\n    runs-on: ubuntu-latest\n    steps:\n      - working-directory: packages/web\n        run: npx wrangler pages deploy public\n`
  );

  const cold = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(cold.issues.files), ['packages/web/functions/helper.ts']);

  const warm = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(warm.issues.files), ['packages/web/functions/helper.ts']);
});

test('Route child wrangler pages deploy --cwd override to root workspace across cold and warm cache', async t => {
  const dir = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-wrangler-child-to-root-'))));
  const cacheLocation = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-wrangler-child-to-root-cache-'))));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
    rmSync(cacheLocation, { recursive: true, force: true });
  });

  mkdirSync(join(dir, 'node_modules/wrangler'), { recursive: true });
  mkdirSync(join(dir, 'public'), { recursive: true });
  mkdirSync(join(dir, 'functions'), { recursive: true });
  mkdirSync(join(dir, 'packages/scripts'), { recursive: true });
  writeFileSync(
    join(dir, 'node_modules/wrangler/package.json'),
    JSON.stringify({ name: 'wrangler', version: '0.0.0' })
  );
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({ name: 'root', workspaces: ['packages/*'], devDependencies: { wrangler: '*' } })
  );
  writeFileSync(join(dir, 'wrangler.toml'), `name = "app"\npages_build_output_dir = "dist"\n`);
  writeFileSync(join(dir, 'public/_worker.js'), `export default { fetch: () => new Response('ok') };\n`);
  writeFileSync(join(dir, 'functions/ping.ts'), `export const onRequest = () => new Response('ping');\n`);
  writeFileSync(
    join(dir, 'packages/scripts/package.json'),
    JSON.stringify({ name: '@test/scripts', scripts: { deploy: 'wrangler pages deploy --cwd ../.. public' } })
  );

  const cold = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(cold.issues.files), ['functions/ping.ts']);

  const warm = await main(await createOptions({ cwd: dir, args: { cache: true, 'cache-location': cacheLocation } }));
  assert.deepEqual(Object.keys(warm.issues.files), ['functions/ping.ts']);
});
