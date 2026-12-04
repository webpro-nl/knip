import assert from 'node:assert/strict';
import { lstatSync } from 'node:fs';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import test from 'node:test';
import picomatch from 'picomatch';
import { resolveImportGlobs } from '../../src/typescript/glob-imports.ts';
import {
  _dirGlob,
  _glob,
  _syncGlob,
  expandIgnorePatterns,
  getGlobState,
  isGitIgnored,
  rebasePattern,
  resetGlobs,
} from '../../src/util/glob.ts';
import { dirname, join, toPosix } from '../../src/util/path.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/resolution/tsc-files-mode');

test('Globs read the queried repository while import globs retain the active run policy', async t => {
  const fixture = 'fixtures/infra/gitignore-mixed-patterns';
  const root = resolve(fixture);
  const other = await copyFixture(fixture);
  t.after(() => rm(other, { recursive: true, force: true }));
  await mkdir(`${other}/.git`);
  await writeFile(`${other}/.gitignore`, 'src/\n');
  resetGlobs(root, true);
  const patterns = ['**/*.ts'];
  assert.deepEqual(_glob({ cwd: root, patterns }), new Set([`${root}/src/entry.ts`]));
  assert.deepEqual(_glob({ cwd: other, patterns }), new Set([`${other}/ignored/orphan.ts`]));
  assert.deepEqual(_glob({ cwd: root, patterns }), new Set([`${root}/src/entry.ts`]));
  assert(isGitIgnored(`${root}/ignored/orphan.ts`));
  assert(isGitIgnored(`${root}/.git/config`));
  assert(isGitIgnored(`${root}/.git/hooks/commit-msg.js`));
  assert(isGitIgnored(`${other}/.git/config`));
  assert(isGitIgnored(`${other}/node_modules/missing.js`));

  const run = resetGlobs(root, false, `${other}/cache`);
  const matches = resolveImportGlobs([{ patterns, cwd: other }], `${root}/index.ts`, pattern => [pattern], root);
  assert.deepEqual(matches.sort(), [`${other}/ignored/orphan.ts`, `${other}/src/entry.ts`]);
  assert.equal(getGlobState(other).cache, run.cache);
  assert.equal(isGitIgnored(`${root}/ignored/orphan.ts`), false);
  assert.equal(isGitIgnored(`${root}/.git/config`), false);
});

test('Import glob bases use the same ignore rules as paths relative to the run root', () => {
  const root = resolve('fixtures/infra/gitignore-negated-basename');
  const containingFile = `${root}/src/index.ts`;
  resetGlobs(root, true);
  assert(isGitIgnored(`${root}/dist/artifact.ts`));
  assert.deepEqual(
    resolveImportGlobs([{ base: '..', patterns: ['dist/*.ts'] }], containingFile, p => [p], root),
    []
  );
  assert.deepEqual(
    resolveImportGlobs([{ base: '../dist', patterns: ['*.ts'] }], containingFile, p => [p], root),
    []
  );
  assert.deepEqual(
    resolveImportGlobs([{ base: '../lib/dist', patterns: ['*.ts'] }], containingFile, p => [p], root),
    [`${root}/lib/dist/helper.ts`]
  );
});

for (const layout of ['nested repository', 'submodule']) {
  test(`Apply the run's ignore rules and the workspace's .gitignore in a ${layout}`, async t => {
    const root = await copyFixture('fixtures/entry/package-entry-points-gitignored-workspace');
    t.after(() => rm(root, { recursive: true, force: true }));
    const nested = `${root}/packages/app`;
    await mkdir(`${root}/.git`);
    if (layout === 'submodule') {
      await mkdir(`${root}/.git/modules/app`, { recursive: true });
      await writeFile(`${nested}/.git`, 'gitdir: ../../.git/modules/app\n');
    } else {
      await mkdir(`${nested}/.git`);
    }
    await writeFile(`${root}/.gitignore`, 'dist/\n*.gen.ts\n');
    await writeFile(`${nested}/.gitignore`, 'generated/\n');
    await writeFile(`${nested}/src/routes.gen.ts`, '');

    const patterns = ['**/*.{js,ts}'];
    resetGlobs(nested, true);
    assert.deepEqual(
      _glob({ cwd: nested, patterns }),
      new Set([
        `${nested}/dist/public.js`,
        `${nested}/src/orphan.ts`,
        `${nested}/src/public.ts`,
        `${nested}/src/routes.gen.ts`,
      ])
    );

    resetGlobs(root, true);
    const paths = [
      'dist/public.js',
      'generated/deep/ignored.js',
      'src/orphan.ts',
      'src/public.ts',
      'src/routes.gen.ts',
    ];
    const visible = new Set([`${nested}/src/orphan.ts`, `${nested}/src/public.ts`]);
    assert.deepEqual(
      {
        fromRoot: _glob({ cwd: root, dir: nested, patterns }),
        fromWorkspace: _glob({ cwd: nested, patterns }),
        ignored: paths.filter(path => isGitIgnored(`${nested}/${path}`)),
      },
      {
        fromRoot: visible,
        fromWorkspace: visible,
        ignored: ['dist/public.js', 'generated/deep/ignored.js', 'src/routes.gen.ts'],
      }
    );
  });
}

test('Point lookups keep the run directory and its parents inside the run policy', async t => {
  const home = await copyFixture('fixtures/infra/gitignore-mixed-patterns');
  t.after(() => rm(home, { recursive: true, force: true }));
  const parent = `${home}/work`;
  const root = `${parent}/project`;
  await mkdir(`${root}/.git`, { recursive: true });
  await writeFile(`${home}/.gitignore`, 'work/\n');
  resetGlobs(root, true);
  for (const path of [root, `${root}/`, parent, `${parent}/`]) assert.equal(isGitIgnored(path), false, path);
});

test('Expand excluded directories to their descendants', () => {
  assert.deepEqual(expandIgnorePatterns(['*', '**', '**/dir', '**/.dot/*', 'dir/!(foo)']), [
    '*',
    '**',
    '**/dir',
    '**/dir/**',
    '**/.dot/*',
    '**/.dot/*/**',
    'dir/!(foo)',
    'dir/!(foo)/**',
  ]);
  assert(picomatch(expandIgnorePatterns(['dir/!(foo)']))('dir/foobar.ts'));
});

test('Return no paths when every pattern is empty or negated', () => {
  assert.deepEqual(_glob({ cwd, patterns: [''], gitignore: false }), new Set());
  assert.deepEqual(_glob({ cwd, patterns: ['!'], gitignore: false }), new Set());
  assert.deepEqual(_glob({ cwd, patterns: ['!src/**'], gitignore: false }), new Set());
});

test('Glob inside a workspace directory with glob characters in its name', async t => {
  const root = toPosix(await realpath(await mkdtemp(join(tmpdir(), 'knip-glob-'))));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dirs = ['(group)', '[id]'].map(name => `${root}/packages/${name}`);
  for (const dir of dirs) {
    await mkdir(`${dir}/src`, { recursive: true });
    await writeFile(`${dir}/src/index.ts`, '');
    await writeFile(`${dir}/src/skip.ts`, '');
  }
  resetGlobs(root, false);
  for (const dir of dirs) {
    const patterns = ['src/*.ts', '!src/skip.ts'];
    assert.deepEqual(_glob({ cwd: root, dir, patterns, gitignore: false }), new Set([`${dir}/src/index.ts`]));
  }
});

test('Rebase entry patterns onto the workspace directory', () => {
  const dir = '/repo';
  const base = '/repo/packages/app';
  assert.equal(rebasePattern('*.ts', base, dir), 'packages/app/*.ts');
  assert.equal(rebasePattern('!skip.ts', base, dir), '!packages/app/skip.ts');
  assert.equal(rebasePattern('/repo/packages/app/*.ts', base, dir), 'packages/app/*.ts');
  assert.equal(rebasePattern('!/repo/packages/app/skip.ts', base, dir), '!packages/app/skip.ts');
  assert.equal(rebasePattern('specs/**/*.js', base, dir), 'packages/app/specs/**/*.js');
  assert.equal(rebasePattern('./scripts/build.sh', base, dir), 'packages/app/scripts/build.sh');
  assert.equal(rebasePattern('*.ts', '/repo/packages/b', '/repo/packages/a'), '../b/*.ts');
  assert.equal(rebasePattern('!skip.ts', '/repo/packages/b', '/repo/packages/a'), '!../b/skip.ts');
});

test('Directory globs include the named directory with a trailing slash or globstar', () => {
  const cwd = resolve('fixtures/infra/gitignore-mixed-patterns');
  for (const pattern of ['src/', 'src/**']) assert.deepEqual(_dirGlob({ cwd, patterns: [pattern] }), new Set(['src/']));
});

const symlinkFixture = resolve('fixtures/infra/glob-symlinks-out-of-scope');
test(
  'Follow a symlinked starting directory without following symlinks discovered during a crawl',
  { skip: !lstatSync(`${symlinkFixture}/src/linked`).isSymbolicLink() },
  () => {
    const cwd = symlinkFixture;
    assert.deepEqual(_syncGlob({ cwd, patterns: 'src/linked/*.ts' }), new Set([`${cwd}/src/linked/cherry.ts`]));
    assert.deepEqual(
      _syncGlob({ cwd, patterns: ['src/linked/*.ts', 'src/index.ts'] }),
      new Set([`${cwd}/src/index.ts`])
    );
  }
);

test('isGitIgnored handles files directly under a filesystem root outside any git repository', () => {
  const root = resolve('fixtures/infra/gitignore-mixed-patterns');
  const fsRoot = process.platform === 'win32' ? `${root.slice(0, 2)}/` : '/';
  assert.equal(dirname(`${fsRoot}outside-file.ts`), fsRoot);
  assert.equal(dirname(fsRoot), fsRoot);

  resetGlobs(root, true);
  assert.equal(isGitIgnored(`${fsRoot}outside-file.ts`), false);
  assert.equal(isGitIgnored(`${fsRoot}outside-dir/file.ts`), false);
  assert.equal(isGitIgnored(`${root}/ignored/orphan.ts`), true);
});
