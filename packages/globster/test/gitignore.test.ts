import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { createGitignore, getGitRoot } from '../src/gitignore.ts';
import { GlobWalker, type GlobInputs } from '../src/glob-walker.ts';
import { dirname, join } from '../src/path.ts';
import { copyFixture, createTree, resolve } from './fixtures.ts';

const cwd = resolve('fixtures/gitignore');

const files = [
  '.env',
  '.env.example',
  '.github/workflows/ci.yml',
  '.gitignore',
  '.husky/pre-commit',
  '.vscode/extensions.json',
  '.vscode/settings.json',
  '.yarn/cache/pkg.zip',
  '.yarn/patches/pkg.patch',
  'coverage/lcov.info',
  'debug.log',
  'dist/index.d.ts',
  'dist/index.js',
  'generated/client.ts',
  'generated/keep/types.ts',
  'keep.log',
  'node_modules/pkg/.github/funding.yml',
  'node_modules/pkg/index.js',
  'node_modules/pkg/schema.generated.ts',
  'packages/app/.gitignore',
  'packages/app/coverage/lcov.info',
  'packages/app/debug.log',
  'packages/app/dist/index.d.ts',
  'packages/app/keep.log',
  'packages/app/local/notes.ts',
  'packages/app/out/index.js',
  'packages/app/src/api.generated.ts',
  'packages/app/src/index.ts',
  'packages/app/src/local/page.ts',
  'packages/app/src/out/page.ts',
  'packages/app/src/schema.generated.ts',
  'packages/app/target/.gitignore',
  'packages/app/target/debug/app',
];

test('createGitignore: point queries follow git (order, scope, excluded parents)', () => {
  const { isIgnored } = createGitignore(cwd);
  assert.deepEqual(
    files.filter(file => isIgnored(join(cwd, file))),
    [
      '.env',
      '.husky/pre-commit',
      '.vscode/extensions.json',
      '.vscode/settings.json',
      '.yarn/cache/pkg.zip',
      'coverage/lcov.info',
      'debug.log',
      'dist/index.d.ts',
      'dist/index.js',
      'generated/client.ts',
      'node_modules/pkg/.github/funding.yml',
      'node_modules/pkg/index.js',
      'node_modules/pkg/schema.generated.ts',
      'packages/app/dist/index.d.ts',
      'packages/app/keep.log',
      'packages/app/local/notes.ts',
      'packages/app/out/index.js',
      'packages/app/src/api.generated.ts',
      'packages/app/target/.gitignore',
      'packages/app/target/debug/app',
    ]
  );
});

test('Escaped separators and backslashes in directory patterns', () => {
  const root = resolve('fixtures/gitignore-syntax');
  const { isIgnored } = createGitignore(root);
  assert.equal(isIgnored(join(root, 'line\nbreak/q'), false), true);
  assert.equal(isIgnored(join(root, 'x\\'), true), true);
  assert.equal(isIgnored(join(root, 'x\\'), false), false);
});

test('Wildcards around a literal match it anywhere in the entry name', () => {
  const dir = createGitignore(cwd).dir(join(cwd, 'packages/app/src'));
  assert.equal(dir.isIgnored('config.swp', false), true);
  assert.equal(dir.isIgnored('config.swp', true), true);
  assert.equal(dir.isIgnored('config-sw', false), false);
  assert.equal(dir.isIgnored('config.sw.keep', false), false);
  assert.equal(dir.isIgnored('build-cache-1', true), true);
  assert.equal(dir.isIgnored('build-cache-1', false), false);
  assert.equal(dir.isIgnored('db-backup*1', false), true);
  assert.equal(dir.isIgnored('db-backup1', false), false);
  assert.equal(dir.isIgnored('part3-file', false), true);
});

test('createGitignore: directory handles', () => {
  const gitignore = createGitignore(cwd);
  const root = gitignore.dir(cwd);
  assert.equal(root.ignored, false);
  assert.equal(root.isIgnored('dist', true), true);
  assert.equal(root.isIgnored('dist', false), false);
  assert.equal(root.isIgnored('generated', true), false);
  assert.equal(gitignore.dir(join(cwd, 'generated')).isIgnored('keep', true), false);
  assert.equal(gitignore.dir(join(cwd, 'generated')).isIgnored('client.ts', false), true);
  assert.equal(gitignore.dir(join(cwd, 'dist')).ignored, true);
  assert.equal(gitignore.dir(join(cwd, 'node_modules/pkg/.github')).ignored, true);
  assert.deepEqual(gitignore.dir(join(cwd, 'packages/app')).ruleFiles, [join(cwd, 'packages/app/.gitignore')]);
  assert.equal(gitignore.dir(join(cwd, 'packages/app')).parent?.path, join(cwd, 'packages'));
});

test('createGitignore: hasGitignore replaces the .gitignore probe', () => {
  const known = new Map([
    [join(cwd, 'packages/app'), false],
    [join(cwd, 'packages/app/target'), true],
  ]);
  const gitignore = createGitignore(cwd, { hasGitignore: dir => known.get(dir) });
  const app = gitignore.dir(join(cwd, 'packages/app'));
  assert.deepEqual(app.ruleFiles, []);
  assert.equal(app.isIgnored('keep.log', false), false);
  assert.equal(app.isIgnored('debug.log', false), true);
  assert.deepEqual(gitignore.dir(join(cwd, 'packages/app/target')).ruleFiles, [
    join(cwd, 'packages/app/target/.gitignore'),
  ]);
  assert.deepEqual(gitignore.dir(join(cwd, 'packages/app/src')).ruleFiles, []);
});

test('createGitignore: directory-only rules resolve the entry type on demand', () => {
  const { isIgnored } = createGitignore(cwd);
  assert.equal(isIgnored(join(cwd, 'dist')), true);
  assert.equal(isIgnored(join(cwd, 'dist'), false), false);
  assert.equal(isIgnored(join(cwd, 'packages/app/src/index.ts')), false);
});

test('An exclusion callback takes precedence over ignore files and applies to point queries', async t => {
  const root = await createTree(t, { '.git/info/exclude': '', '.gitignore': '!vendor/\n*.log\n' });
  const metadata = join(root, 'metadata');
  const exclude = (dir: string, name: string) => name === 'vendor' || (dir === metadata && name !== 'hooks');
  const { isIgnored: excluded } = createGitignore(root, { exclude });
  assert.equal(excluded(join(root, 'apps/vendor'), true), true);
  assert.equal(excluded(join(root, 'vendor'), true), true);
  assert.equal(excluded(join(root, 'metadata/config'), false), true);
  assert.equal(excluded(join(root, 'metadata/hooks/pre-commit'), false), false);
  assert.equal(excluded(join(root, 'apps/metadata/config'), false), false);
  assert.equal(excluded(join(root, '../vendor'), true), true);
  assert.equal(excluded(join(root, 'debug.log'), false), true);
  const { isIgnored } = createGitignore(root);
  assert.equal(isIgnored(join(root, 'vendor'), true), false);
  assert.equal(isIgnored(join(root, 'node_modules'), true), false);
  assert.equal(isIgnored(join(root, '.git/config'), false), false);
});

test('createGitignore: .git file in cwd and ancestor (worktree)', async t => {
  const fixture = await copyFixture('fixtures/glob-worktree', 'knip-gitignore-worktree-');
  t.after(() => fs.rm(fixture, { recursive: true, force: true }));
  const worktreeRoot = join(fixture, 'root');
  await fs.copyFile(join(worktreeRoot, 'dot-git'), join(worktreeRoot, '.git'));
  const gitDir = join(fixture, 'mock-git-dir');
  const subdir = join(worktreeRoot, 'subdir');
  const engine = createGitignore(subdir);
  const inputs: GlobInputs = { directories: new Set([worktreeRoot, subdir]), files: new Set(), missing: new Set() };
  engine.collectInputs(inputs, [engine.dir(subdir)]);
  assert.deepEqual(
    inputs.files,
    new Set([
      join(worktreeRoot, '.git'),
      join(gitDir, 'info/exclude'),
      join(worktreeRoot, '.gitignore'),
      join(subdir, '.gitignore'),
    ])
  );
  assert.deepEqual(inputs.missing, new Set([join(subdir, '.git'), join(gitDir, 'commondir')]));
  for (const dir of [worktreeRoot, join(worktreeRoot, 'subdir')]) {
    const { isIgnored } = createGitignore(dir);
    assert.equal(isIgnored(join(worktreeRoot, 'worktree-exclude-ignored'), false), true);
    assert.equal(isIgnored(join(worktreeRoot, 'data/file.ts'), false), true);
    assert.equal(isIgnored(join(worktreeRoot, 'src/data/file.ts'), false), false);
    assert.equal(isIgnored(join(worktreeRoot, 'subdir/worktree-ignored'), false), true);
    assert.equal(isIgnored(join(worktreeRoot, 'subdir/subdir-ignored'), false), true);
    assert.equal(isIgnored(join(worktreeRoot, 'subdir-ignored'), false), false);
    assert.equal(isIgnored(join(worktreeRoot, '../beyond-worktree-ignored'), false), false);
  }
});

test('createGitignore: the cwd and its ancestors are never ignored, paths below them follow git', async t => {
  const paths = [
    'sandbox/proj/src/unused.ts',
    'sandbox/proj/src/proj/a.ts',
    'sandbox/proj/gen/a.ts',
    'sandbox/proj/debug.log',
    'sandbox/other/a.ts',
    'sandbox/pr/a.ts',
  ];
  const base = ['sandbox/proj/gen/a.ts', 'sandbox/proj/debug.log'];
  const shapes: [string, string, string[]][] = [
    ['.gitignore', 'sandbox/', base],
    ['.gitignore', 'sandbox/**', paths],
    [
      '.gitignore',
      '/sandbox/*',
      ['sandbox/proj/gen/a.ts', 'sandbox/proj/debug.log', 'sandbox/other/a.ts', 'sandbox/pr/a.ts'],
    ],
    ['.gitignore', '*', paths],
    ['.gitignore', 'proj/', ['sandbox/proj/src/proj/a.ts', ...base]],
    ['.git/info/exclude', 'sandbox', base],
    ['sandbox/.gitignore', '/proj', base],
    ['sandbox/.gitignore', '*', paths],
  ];
  for (const [file, rule, ignored] of shapes) {
    const files: Record<string, string> = {
      '.git/info/exclude': '',
      '.gitignore': '*.log\n/sandbox/proj/gen/\n',
    };
    for (const path of paths) files[path] = '';
    files[file] = `${files[file] ?? ''}${rule}\n`;
    const root = await createTree(t, files);
    const cwd = join(root, 'sandbox/proj');
    const gitignore = createGitignore(cwd);
    const message = `${file}: ${rule}`;
    assert.equal(gitignore.dir(join(root, 'sandbox')).ignored, false, message);
    assert.equal(gitignore.dir(cwd).ignored, false, message);
    assert.equal(gitignore.isIgnored(join(root, 'sandbox')), false, message);
    assert.equal(gitignore.isIgnored(cwd), false, message);
    assert.deepEqual(
      paths.filter(path => gitignore.isIgnored(join(root, path))),
      ignored,
      message
    );
  }
});

test('getGitRoot: the nearest checkout with a .git directory or file, else the filesystem root', async t => {
  const root = await createTree(t, {
    '.git/info/exclude': '',
    'apps/web/src/a.ts': '',
    'vendor/lib/.git': 'gitdir: ../../.git/modules/lib\n',
    'vendor/lib/src/b.ts': '',
  });
  const outside = await createTree(t, { 'src/c.ts': '' });
  assert.equal(getGitRoot(join(root, 'apps/web/src')), root);
  assert.equal(getGitRoot(root), root);
  assert.equal(getGitRoot(join(root, 'vendor/lib/src')), join(root, 'vendor/lib'));
  const filesystemRoot = process.platform === 'win32' ? outside.slice(0, 3) : '/';
  assert.equal(getGitRoot(join(outside, 'src')), filesystemRoot);
  assert.equal(createGitignore(getGitRoot(join(outside, 'src'))).root, filesystemRoot);
  assert.equal(getGitRoot(dirname(`${filesystemRoot}file.ts`)), filesystemRoot);
  assert.equal(createGitignore(join(root, 'apps/web')).root, root);
  assert.equal(createGitignore(join(root, 'vendor/lib/src')).root, join(root, 'vendor/lib'));
});

test('createGitignore: rules below the cwd keep their negations and allowlists', async t => {
  const cases: [string, Record<string, string>, string, string[]][] = [
    [
      'negated cwd',
      { '.git/info/exclude': '', '.gitignore': 'build/\n!/tools/build/\n' },
      'tools/build',
      ['build/out.ts'],
    ],
    ['allowlist', { '.git/info/exclude': '', '.gitignore': '*\n!*/\n!*.ts\n' }, 'sub', ['b.js', 'deep/c.js']],
    ['without .git', { '.gitignore': 'build\n' }, 'build/proj', ['build/out.ts']],
  ];
  for (const [label, rules, dir, ignored] of cases) {
    const files = ['src/a.ts', 'build/out.ts', 'b.js', 'deep/c.js'];
    const tree: Record<string, string> = { ...rules };
    for (const file of files) tree[`${dir}/${file}`] = '';
    const root = await createTree(t, tree);
    const cwd = join(root, dir);
    const { isIgnored } = createGitignore(cwd);
    assert.equal(isIgnored(cwd), false, label);
    assert.deepEqual(
      files.filter(file => isIgnored(join(cwd, file))),
      ignored,
      label
    );
  }
});

test('createGitignore: ancestor negations that match the cwd still apply', async t => {
  const root = await createTree(t, {
    '.git/info/exclude': '',
    '.gitignore': '*.log\n!sandbox/**\n',
    'sandbox/proj/debug.log': '',
  });
  const { isIgnored } = createGitignore(join(root, 'sandbox/proj'));
  assert.equal(isIgnored(join(root, 'sandbox/proj/debug.log')), false);
});

test('createGitignore: a cwd below node_modules is not ignored', async t => {
  const root = await createTree(t, { '.git/info/exclude': '', 'node_modules/pkg/index.ts': '' });
  const exclude = (_dir: string, name: string) => name === 'node_modules';
  const { isIgnored } = createGitignore(join(root, 'node_modules/pkg'), { exclude });
  assert.equal(isIgnored(join(root, 'node_modules/pkg/index.ts')), false);
});

test('createGitignore: without .git, ancestor .gitignore files apply (a rule with a slash is anchored)', async t => {
  const root = await createTree(t, {
    '.gitignore': '*.log\n/proj/dist/\nproj/lib\n',
    'proj/lib/index.js': '',
    'proj/src/proj/lib/index.js': '',
    'proj/src/dist/index.js': '',
    'proj/.gitignore': 'tmp\n',
    'proj/debug.log': '',
    'proj/dist/index.js': '',
    'proj/tmp': '',
    'proj/src/index.ts': '',
  });
  const cwd = join(root, 'proj');
  const gitignore = createGitignore(cwd);
  assert.deepEqual(gitignore.dir(root).ruleFiles, [join(root, '.gitignore')]);
  assert.deepEqual(gitignore.dir(cwd).ruleFiles, [join(cwd, '.gitignore')]);
  assert.equal(gitignore.isIgnored(join(cwd, 'debug.log')), true);
  assert.equal(gitignore.isIgnored(join(cwd, 'dist/index.js')), true);
  assert.equal(gitignore.isIgnored(join(cwd, 'lib/index.js')), true);
  assert.equal(gitignore.isIgnored(join(cwd, 'src/proj/lib/index.js')), false);
  assert.equal(gitignore.isIgnored(join(cwd, 'src/dist/index.js')), false);
  assert.equal(gitignore.isIgnored(join(cwd, 'tmp')), true);
  assert.equal(gitignore.isIgnored(join(cwd, 'src/index.ts')), false);
});

test('createGitignore: inputs', async t => {
  const root = await createTree(t, {
    '.git/info/exclude': '',
    '.gitignore': '*.log\n',
    'apps/web/.gitignore': 'dist\n',
    'apps/web/src/index.ts': '',
  });
  const cwd = join(root, 'apps/web');
  const { dir, collectInputs } = createGitignore(cwd);
  const inputs = {
    directories: new Set([cwd, join(cwd, 'src'), join(cwd, '.git')]),
    files: new Set<string>(),
    missing: new Set<string>(),
  };
  collectInputs(inputs, [dir(join(cwd, 'src')), dir(join(cwd, '.git'))]);
  assert.deepEqual(inputs, {
    directories: new Set([cwd, join(cwd, 'src'), join(cwd, '.git')]),
    files: new Set([
      join(root, '.git'),
      join(root, '.git/info/exclude'),
      join(cwd, '.gitignore'),
      join(root, '.gitignore'),
    ]),
    missing: new Set([
      join(cwd, '.git'),
      join(root, 'apps/.git'),
      join(root, '.git/commondir'),
      join(root, 'apps/.gitignore'),
    ]),
  });
});

test(
  'createGitignore: a failed .gitignore read is a read error',
  { skip: process.platform === 'win32' || process.getuid?.() === 0 },
  async t => {
    for (const file of ['.gitignore', 'locked/.gitignore']) {
      const root = await createTree(t, { '.git/info/exclude': '', [file]: '*.ts\n', 'locked/a.ts': '' });
      await fs.chmod(join(root, file), 0o000);
      const { isIgnored, dir, collectInputs } = createGitignore(root);
      const inputs: GlobInputs = { directories: new Set([root]), files: new Set(), missing: new Set() };
      assert.equal(isIgnored(join(root, 'locked/a.ts')), false, file);
      collectInputs(inputs, [dir(join(root, 'locked'))]);
      assert.equal(inputs.readError, true, file);
    }
  }
);

test(
  'Follow info/exclude symlinks and skip working-tree .gitignore symlinks',
  { skip: process.platform === 'win32' },
  async t => {
    const root = await createTree(t, { '.git/info/rules': '*.log', rules: '*.ts', 'src/a.ts': '', 'src/a.log': '' });
    await fs.symlink('rules', join(root, '.git/info/exclude'));
    await fs.symlink('rules', join(root, '.gitignore'));
    await fs.symlink('../rules', join(root, 'src/.gitignore'));

    const point = createGitignore(root, { hasGitignore: dir => dir === root || undefined });
    assert.equal(point.isIgnored(join(root, 'src/a.ts'), false), false);
    assert.equal(point.isIgnored(join(root, 'src/a.log'), false), true);

    const walker = new GlobWalker();
    const gitignore = createGitignore(root, { hasGitignore: dir => walker.hasGitignore(dir) });
    assert.deepEqual(walker.globSync(['src/*'], { cwd: root, gitignore }), new Set(['src/a.ts']));
    assert.equal(walker.hasGitignore(join(root, 'src')), false);
  }
);

for (const gitdir of ['directory', 'relative', 'absolute']) {
  for (const commondir of ['none', 'relative', 'absolute']) {
    test(`createGitignore: info/exclude (gitdir: ${gitdir}, commondir: ${commondir})`, async t => {
      const root = await copyFixture('fixtures/glob-worktree/common-dir', 'knip-gitignore-common-dir-');
      t.after(() => fs.rm(root, { recursive: true, force: true }));
      const cwd = join(root, 'checkout');
      const gitDir = gitdir === 'directory' ? join(cwd, '.git') : join(root, 'mock-git-dir');
      const commonDir = commondir === 'none' ? gitDir : join(root, 'metadata');
      if (gitdir === 'directory') {
        await fs.cp(join(root, 'mock-git-dir'), gitDir, { recursive: true });
        await fs.copyFile(join(cwd, 'commondir'), join(gitDir, 'commondir'));
      } else if (gitdir === 'relative') {
        await fs.copyFile(resolve('fixtures/glob-worktree/root/dot-git'), join(cwd, '.git'));
      } else {
        await fs.writeFile(join(cwd, '.git'), `gitdir: ${gitDir}\n`);
      }
      if (commondir === 'none') {
        await fs.rm(join(gitDir, 'commondir'));
        await fs.copyFile(join(root, 'metadata/info/exclude'), join(gitDir, 'info/exclude'));
      } else if (commondir === 'absolute') {
        await fs.writeFile(join(gitDir, 'commondir'), `${commonDir}\n`);
      }
      const gitignore = createGitignore(cwd);
      assert.deepEqual(gitignore.dir(cwd).ruleFiles, [join(commonDir, 'info/exclude')]);
      const inputs: GlobInputs = { directories: new Set([cwd]), files: new Set(), missing: new Set() };
      gitignore.collectInputs(inputs, [gitignore.dir(cwd)]);
      const commonDirFile = join(gitDir, 'commondir');
      assert.deepEqual(
        inputs.files,
        new Set([join(cwd, '.git'), join(commonDir, 'info/exclude'), ...(commondir === 'none' ? [] : [commonDirFile])])
      );
      assert.deepEqual(inputs.missing, new Set(commondir === 'none' ? [commonDirFile] : []));
      assert.equal(gitignore.isIgnored(join(cwd, '.local-backups/unused.ts')), true);
      assert.equal(gitignore.isIgnored(join(cwd, 'nested/.local-backups/unused.ts')), false);
      assert.equal(gitignore.isIgnored(join(cwd, 'data/unused.ts')), true);
      assert.equal(gitignore.isIgnored(join(cwd, 'src/data/unused.ts')), false);
      assert.equal(gitignore.isIgnored(join(cwd, 'local-only.ts')), false);
    });
  }
}

test('createGitignore: isIgnored does not throw ENOTDIR when an ancestor path is a file', async t => {
  const dir = await fs.mkdtemp(join(tmpdir(), 'globster-enotdir-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(join(dir, '.gitignore'), '*.log\n');
  await fs.writeFile(join(dir, 'style.css'), '.plain {}\n');

  const gitignore = createGitignore(dir);
  assert.equal(gitignore.isIgnored(join(dir, 'style.css/_index.scss')), false);
  assert.equal(gitignore.isIgnored(join(dir, 'style.css/debug.log')), true);
});
