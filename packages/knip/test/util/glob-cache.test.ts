import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, renameSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import test, { type TestContext } from 'node:test';
import { createGitignore, GlobWalker } from 'globster';
import { _glob, _syncGlob, resetGlobs } from '../../src/util/glob.ts';
import { createGlobCache } from '../../src/util/glob-cache.ts';
import { basename, join } from '../../src/util/path.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';

const setup = async (t: TestContext, isRepository = true) => {
  const cwd = await copyFixture('fixtures/infra/cache-glob-new-entry');
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  if (isRepository) execFileSync('git', ['init', '-q', '--template='], { cwd });
  mkdirSync(join(cwd, 'node_modules'));
  return cwd;
};

const glob = (cwd: string, pattern = 'src/**/*.ts', withRules = true) => {
  const cache = createGlobCache(join(cwd, 'node_modules'));
  const { walker, getGitignore } = resetGlobs(cwd, withRules);
  const gitignore = getGitignore?.(cwd);
  let crawled = false;
  const paths = cache.get(
    [cwd, String(withRules), pattern],
    inputs => {
      crawled = true;
      return walker.globSync([pattern], { cwd, dot: true, gitignore, inputs });
    },
    !!gitignore
  );
  cache.flush();
  return { paths, crawled };
};

for (const [kind, find] of Object.entries({ default: _glob, sync: _syncGlob })) {
  const run = (runCwd: string, cwd: string, cacheLocation?: string) => {
    const { walker, cache } = resetGlobs(runCwd, true, cacheLocation);
    find({ cwd: runCwd, patterns: ['index.ts'], gitignore: true });
    const paths: string[] = [];
    for (const path of find({ cwd, patterns: ['*.ts'], gitignore: true })) paths.push(basename(path));
    cache?.flush();
    return { paths: paths.sort(), listedCwd: walker.hasGitignore(cwd) !== undefined };
  };

  test(`Cached ${kind} globs respect the directory where the run started`, async t => {
    const root = await setup(t);
    const src = join(root, 'src');
    const orchard = join(src, 'orchard');
    const cache = join(root, 'node_modules');
    writeFileSync(join(root, '.gitignore'), 'src/\n');
    assert.deepEqual(run(src, orchard, cache), { paths: ['apple.ts'], listedCwd: true });
    assert.deepEqual(run(src, orchard, cache), { paths: ['apple.ts'], listedCwd: false });
    assert.deepEqual(run(root, orchard).paths, []);
    assert.deepEqual(run(root, orchard, cache).paths, []);
  });

  test(`Cached ${kind} globs follow a new Git root outside the run directory`, async t => {
    const root = await setup(t);
    const project = join(root, 'project');
    const src = join(root, 'src');
    const orchard = join(src, 'orchard');
    const cache = join(root, 'node_modules');
    mkdirSync(project);
    writeFileSync(join(orchard, 'pear.ts'), '');
    writeFileSync(join(root, '.gitignore'), 'pear.ts\n');
    assert.deepEqual(run(project, orchard, cache), { paths: ['apple.ts'], listedCwd: true });
    assert.deepEqual(run(project, orchard, cache), { paths: ['apple.ts'], listedCwd: false });
    execFileSync('git', ['init', '-q', '--template=', src]);
    assert.deepEqual(run(project, orchard).paths, ['apple.ts', 'pear.ts']);
    assert.deepEqual(run(project, orchard, cache).paths, ['apple.ts', 'pear.ts']);
  });
}

test('Staging a file leaves cached globs valid', async t => {
  const cwd = await setup(t);
  const dotGit = join(cwd, '.git');
  utimesSync(dotGit, 1, 1);
  const paths = new Set(['index.ts', 'src/grove/lemon.spec.ts', 'src/orchard/apple.ts']);
  const all = () => glob(cwd, '**/*.ts');
  assert.deepEqual(all(), { paths, crawled: true });
  assert.deepEqual(all(), { paths, crawled: false });
  execFileSync('git', ['add', 'index.ts'], { cwd });
  assert.notEqual(statSync(dotGit).mtimeMs, 1000);
  assert.deepEqual(all(), { paths, crawled: false });

  mkdirSync(join(dotGit, 'hooks'), { recursive: true });
  writeFileSync(join(dotGit, 'hooks/pre-commit.ts'), '');
  assert.deepEqual(all(), { paths, crawled: false });
  assert.deepEqual(glob(cwd, '.git/hooks/*.ts').paths, new Set());
  const hooks = () => glob(cwd, '.git/hooks/*.ts', false);
  assert.deepEqual(hooks(), { paths: new Set(['.git/hooks/pre-commit.ts']), crawled: true });
  assert.deepEqual(hooks(), { paths: new Set(['.git/hooks/pre-commit.ts']), crawled: false });
});

test('Explicit globs observe new files in the Git directory', async t => {
  const cwd = await setup(t);
  utimesSync(join(cwd, '.git'), 1, 1);
  const all = () => glob(cwd, '.git/**/*', false);
  const cold = all();
  assert.ok(cold.paths.size > 0);
  assert.deepEqual(all(), { paths: cold.paths, crawled: false });
  writeFileSync(join(cwd, '.git/marker'), '');
  assert.ok(all().paths.has('.git/marker'));
});

test('Cached globs that name the Git directory observe its new files', async t => {
  const root = await setup(t);
  const git = join(root, '.git');
  utimesSync(git, 1, 1);
  const run = () => {
    const { cache } = resetGlobs(join(root, 'src'), true, join(root, 'node_modules'));
    const paths = _glob({ cwd: root, patterns: ['index.ts', '.git/*.ts'], gitignore: false });
    cache?.flush();
    return paths;
  };
  assert.deepEqual(run(), new Set([join(root, 'index.ts')]));
  writeFileSync(join(git, 'marker.ts'), '');
  assert.deepEqual(run(), new Set([join(git, 'marker.ts'), join(root, 'index.ts')]));
});

test('Globs that reuse directory listings track edits to nested ignore rules', async t => {
  const cwd = await setup(t);
  const src = join(cwd, 'src');
  const ruleFile = join(src, '.gitignore');
  writeFileSync(ruleFile, '');
  utimesSync(ruleFile, 1, 1);
  const run = () => {
    const cache = createGlobCache(join(cwd, 'node_modules'));
    const walker = new GlobWalker();
    const gitignore = createGitignore(cwd, { hasGitignore: dir => walker.hasGitignore(dir) });
    const find = (pattern: string) =>
      cache.get([cwd, pattern], inputs => walker.globSync([pattern], { cwd, gitignore, inputs }), true);
    const results = [find('src/**/*.ts'), find('src/**/*.spec.ts')];
    cache.flush();
    return results;
  };
  assert.deepEqual(run(), [
    new Set(['src/grove/lemon.spec.ts', 'src/orchard/apple.ts']),
    new Set(['src/grove/lemon.spec.ts']),
  ]);
  const mtime = statSync(src).mtimeMs;
  writeFileSync(ruleFile, '*.spec.ts\n');
  assert.equal(statSync(src).mtimeMs, mtime);
  assert.deepEqual(run(), [new Set(['src/orchard/apple.ts']), new Set()]);
});

for (const isRepository of [true, false]) {
  test(`Ancestor rules invalidate a glob only when their inputs change (repository: ${isRepository})`, async t => {
    const parent = await setup(t, isRepository);
    const cwd = join(parent, 'src');
    mkdirSync(join(cwd, 'node_modules'));
    utimesSync(parent, 1, 1);
    const all = () => glob(cwd, '**/*.ts');
    const paths = new Set(['grove/lemon.spec.ts', 'orchard/apple.ts']);
    assert.deepEqual(all(), { paths, crawled: true });
    assert.deepEqual(all(), { paths, crawled: false });
    writeFileSync(join(parent, 'unrelated'), '');
    assert.deepEqual(all(), { paths, crawled: false });
    writeFileSync(join(parent, '.gitignore'), '/src/orchard/');
    assert.deepEqual(all(), { paths: new Set(['grove/lemon.spec.ts']), crawled: true });
    if (process.platform !== 'win32') {
      renameSync(join(parent, '.gitignore'), join(parent, 'rules'));
      symlinkSync('rules', join(parent, '.gitignore'));
      assert.deepEqual(all(), { paths, crawled: true });
    }
  });
}

test(
  'A warm glob retries a previously unreadable directory',
  { skip: process.platform === 'win32' || process.getuid?.() === 0 },
  async t => {
    const cwd = await setup(t);
    const orchard = join(cwd, 'src/orchard');
    chmodSync(orchard, 0);
    try {
      assert.deepEqual(glob(cwd).paths, new Set(['src/grove/lemon.spec.ts']));
    } finally {
      chmodSync(orchard, 0o755);
    }
    assert.deepEqual(glob(cwd).paths, new Set(['src/grove/lemon.spec.ts', 'src/orchard/apple.ts']));
  }
);

test(
  'A warm glob retries an unreadable .gitignore when its permissions change',
  { skip: process.platform === 'win32' || process.getuid?.() === 0 },
  async t => {
    const cwd = await setup(t);
    const paths = new Set(['src/grove/lemon.spec.ts', 'src/orchard/apple.ts']);
    const ruleFile = join(cwd, 'src/.gitignore');
    assert.deepEqual(glob(cwd), { paths, crawled: true });
    assert.deepEqual(glob(cwd), { paths, crawled: false });
    writeFileSync(ruleFile, '[z-a]tmp\norchard/\n');
    chmodSync(ruleFile, 0);
    try {
      assert.deepEqual(glob(cwd), { paths, crawled: true });
    } finally {
      chmodSync(ruleFile, 0o644);
    }
    const visible = new Set(['src/grove/lemon.spec.ts']);
    assert.deepEqual(glob(cwd), { paths: visible, crawled: true });
    assert.deepEqual(glob(cwd), { paths: visible, crawled: false });
  }
);
