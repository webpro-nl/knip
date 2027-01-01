import assert from 'node:assert/strict';
import { copyFile, readdir, readFile, rename, rm } from 'node:fs/promises';
import test from 'node:test';
import { deserialize } from 'node:v8';
import { join } from '../../src/util/path.ts';
import { compareStrings } from '../../src/util/string.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';
import { exec } from '../helpers/exec.ts';
import { resolve } from '../helpers/resolve.ts';

for (const [value, message] of [
  ['string', 'Missing environment'],
  ['undefined', 'undefined'],
  ['null', 'null'],
  ['error', 'Missing environment'],
]) {
  for (const isAsync of [false, true]) {
    const env = { KNIP_TEST_THROW: value, KNIP_TEST_ASYNC: String(isAsync) };
    const configSource = resolve('fixtures/plugin-config/resolve-config-error/throw.cjs');

    test(`Optional config failure retains AST entries (${value}, async: ${isAsync})`, async () => {
      const cwd = await copyFixture('fixtures/plugins/next-page-extensions');
      try {
        const configPath = join(cwd, 'next.config.js');
        await copyFile(configSource, configPath);

        const result = exec('knip --no-progress --reporter json --include files', { cwd, env });
        assert.equal(result.stderr, '');
        assert.equal(result.status, 1);
        const report = JSON.parse(result.stdout);
        report.issues.sort((a: { file: string }, b: { file: string }) => compareStrings(a.file, b.file));
        assert.deepEqual(report, {
          issues: [
            { file: 'site/pages/component.tsx', files: [{ name: 'site/pages/component.tsx' }] },
            { file: 'src/unused.ts', files: [{ name: 'src/unused.ts' }] },
          ],
          suppressed: [],
        });
      } finally {
        await rm(cwd, { recursive: true, force: true });
      }
    });

    test(`Required config failure reports its cause (${value}, async: ${isAsync})`, async () => {
      const cwd = await copyFixture('fixtures/plugin-config/resolve-config-error');
      try {
        await copyFile(configSource, join(cwd, 'vite.config.ts'));

        const result = exec('knip --no-progress --no-exit-code', { cwd, env });
        assert.equal(result.status, 2);
        assert.equal(
          result.stderr,
          `ERROR: Error loading vite.config.ts (${message})\nERROR: Please fix or visit https://knip.dev/reference/known-issues`
        );
      } finally {
        await rm(cwd, { recursive: true, force: true });
      }
    });
  }
}

const skipIfBun = typeof Bun !== 'undefined' ? test.skip : test;

const rejections = resolve('fixtures/plugin-config/floating-rejections');

const knownIssues = 'ERROR: Please fix or visit https://knip.dev/reference/known-issues';

test('A Drizzle config with an inherited schema reports runtime load errors', () => {
  const cwd = resolve('fixtures/plugins/drizzle');
  const result = exec('knip --no-progress --no-exit-code', { cwd, env: { KNIP_TEST_DRIZZLE_SCHEMA: '' } });
  assert.equal(result.status, 2);
  assert.equal(result.stderr, `ERROR: Error loading drizzle-inherited.config.ts (Missing schema path)\n${knownIssues}`);
});

test('A JavaScript export in a JSON config cannot supply AST inputs or skip loading', async t => {
  const cwd = await copyFixture('fixtures/plugins/drizzle');
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await rename(join(cwd, 'drizzle.config.ts'), join(cwd, 'drizzle-archive.config.json'));

  const result = exec('knip --no-progress --reporter json --include files', { cwd });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /^ERROR: Error loading drizzle-archive\.config\.json /m);
  const unused = JSON.parse(result.stdout)
    .issues.map(({ file }: { file: string }) => file)
    .sort();
  assert.deepEqual(unused, ['history.ts', 'src/archive.ts', 'src/db/schema/nested/posts.ts', 'src/schema.ts']);
});

skipIfBun('Immediate floating rejection in a config fails the run after reporting', () => {
  const result = exec('knip --no-progress --reporter json --include files --workspace packages/immediate', {
    cwd: rejections,
  });
  assert.equal(result.status, 2);
  assert.equal(
    result.stderr,
    `ERROR: Unhandled rejection, likely from packages/immediate/next.config.js (boom)\n${knownIssues}`
  );
  assert.deepEqual(JSON.parse(result.stdout), {
    issues: [{ file: 'packages/immediate/src/unused.ts', files: [{ name: 'packages/immediate/src/unused.ts' }] }],
    suppressed: [],
  });
});

skipIfBun('Floating rejection in a config should not let --fix change package.json', async t => {
  const cwd = await copyFixture('fixtures/plugin-config/floating-rejections');
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const manifest = join(cwd, 'packages/later-load/package.json');
  const before = await readFile(manifest, 'utf8');

  const result = exec('knip --no-progress --fix --workspace packages/later-load', { cwd });
  assert.equal(result.status, 2);
  assert.match(result.stdout, /^Unused dependencies \(1\)$/m);
  assert.equal(await readFile(manifest, 'utf8'), before);
});

skipIfBun('Late floating rejection in a config fails the run after reporting', () => {
  const result = exec('knip --no-progress --no-exit-code --reporter json --include files --workspace packages/late', {
    cwd: rejections,
  });
  assert.equal(result.status, 2);
  assert.equal(
    result.stderr,
    `ERROR: Unhandled rejection, likely from packages/late/next.config.js (boom)\n${knownIssues}`
  );
  assert.deepEqual(JSON.parse(result.stdout), { issues: [], suppressed: [] });
});

skipIfBun('Rejection through a shared service started by another config fails the run', () => {
  const result = exec('knip --no-progress --reporter json --include files', { cwd: rejections });
  assert.equal(result.status, 2);
  assert.match(
    result.stderr,
    /^ERROR: Unhandled rejection, likely from packages\/service-(caller\/vite\.config\.ts|starter\/next\.config\.js) \(service boom\)$/m
  );
});

skipIfBun('Configs from a run with a floating rejection are not served from the cache on the next run', async () => {
  const cwd = await copyFixture('fixtures/plugin-config/floating-rejections');
  try {
    for (let run = 0; run < 2; run++) {
      const result = exec('knip --no-progress --cache', { cwd });
      assert.equal(result.status, 2);
      assert.match(
        result.stderr,
        /likely from packages\/service-(caller\/vite\.config\.ts|starter\/next\.config\.js) \(service boom\)/
      );
    }
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});

skipIfBun('Configs loaded after a floating rejection are not written to the cache', async () => {
  const cwd = await copyFixture('fixtures/plugin-config/floating-rejections');
  try {
    const result = exec('knip --no-progress --cache --workspace packages/later-load', { cwd });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /likely from packages\/later-load\/next\.config\.js \(boom\)/);
    const cacheDir = join(cwd, 'node_modules/.cache/knip');
    const [cacheFile] = (await readdir(cacheDir)).filter(name => name.startsWith('plugins-packages-later-load'));
    const [, entries] = deserialize(await readFile(join(cacheDir, cacheFile)));
    assert.deepEqual([...entries.keys()], []);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});

test('Floating rejection while loading the Knip config fails the run after reporting', () => {
  const result = exec('knip --no-progress --config rejecting-knip.mjs --workspace .', { cwd: rejections });
  assert.equal(result.status, 2);
  assert.equal(result.stderr, `ERROR: Unhandled rejection (startup boom)\n${knownIssues}`);
});

test('Floating rejection outside plugin configs fails the run', () => {
  const result = exec('knip --no-progress --workspace . --reporter ./rejecting-reporter.mjs', { cwd: rejections });
  assert.equal(result.status, 2);
  assert.equal(result.stderr, `ERROR: Unhandled rejection (reporter boom)\n${knownIssues}`);
});
