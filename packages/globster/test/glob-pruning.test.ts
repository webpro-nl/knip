import assert from 'node:assert/strict';
import fs, { lstatSync, readdirSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import test, { type TestContext } from 'node:test';
import picomatch from 'picomatch';
import { createGitignore } from '../src/gitignore.ts';
import { escapePath, glob, globSync, GlobWalker } from '../src/glob-walker.ts';
import { join, relative, toPosix } from '../src/path.ts';
import { createTree, resolve } from './fixtures.ts';

const cwd = resolve('../../knip/fixtures/entry/route-segments');

const skipIfBun = typeof Bun !== 'undefined' ? test.skip : test;

test('Pruning preserves picomatch results across literal and dynamic path segments', () => {
  const allFiles = [];
  for (const entry of readdirSync(cwd, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) allFiles.push(relative(cwd, join(toPosix(entry.parentPath), entry.name)));
  }
  const walker = new GlobWalker();
  const patterns = [
    '(a/)+x.ts',
    '(a/|b/)+x.ts',
    '(?:a/)+x.ts',
    'a/(a/)+x.ts',
    '(.generated/)+deep/module.ts',
    'src/app/(site)/page.ts',
    'src/app/(site)/page.{js,ts}',
    'src/app/[id]/page.ts',
    'src/app/\\(site\\)/*.ts',
    'src/app/\\[id\\]/*.ts',
    'src/app/(site)/*.ts',
    'src/app/[id]/*.ts',
    'src/app/{(site),[id]}/*.ts',
    'src/{app/(site),app/i}/*.ts',
    'src/!(app/site)/**/*.ts',
    '{*,src/app/**}.ts',
    '\\!route/{a}/@slot/+page/module.ts',
    '\\!route/\\{a\\}/**/+page/*.ts',
    '**/{a}/@slot/+page/*.ts',
    '**/*.ts',
    '**/.generated/**/*.ts',
    '.generated/**/*.ts',
    '{.generated/deep,absent}/module.ts',
  ];
  for (const dot of [false, true]) {
    for (const nocase of [false, true]) {
      for (const pattern of patterns) {
        const match = picomatch(pattern, { dot, posix: true, nocase });
        const files = walker.globSync([pattern], { cwd, dot, caseSensitiveMatch: !nocase });
        assert.deepEqual(files, new Set(allFiles.filter(file => match(file))), `${pattern} nocase=${nocase}`);
      }
    }
  }
});

test('A glob without dot matching skips unnamed hidden directories', () => {
  const inputs = { directories: new Set<string>(), files: new Set<string>(), missing: new Set<string>() };
  const walker = new GlobWalker();
  walker.globSync(['**/*.ts'], { cwd, dot: false, inputs });
  assert(!inputs.directories.has(join(cwd, '.generated')));
  assert.deepEqual(
    walker.globSync(['{.generated/deep,absent}/module.ts'], { cwd, dot: false, inputs }),
    new Set(['.generated/deep/module.ts'])
  );
  assert(!inputs.directories.has(join(cwd, '.metadata')));
});

test('Matches terminal brace alternatives under a literal directory', () => {
  const walker = new GlobWalker();
  assert.deepEqual(walker.globSync(['src/app/i/page.{js,ts}'], { cwd }), new Set(['src/app/i/page.ts']));
  assert.deepEqual(
    walker.globSync(['a/**/x.{js,ts}'], { cwd, dot: true }),
    new Set(['a/a/a/x.ts', 'a/a/x.ts', 'a/x.ts'])
  );
});

test('A walk enters .git unless the call excludes it by callback or by pattern', async t => {
  const root = await createTree(t, {
    '.git/hooks/pre-commit': '',
    '.git/other.ts': '',
    '.husky/hooks/pre-commit': '',
    'node_modules/pkg/index.ts': '',
    'sub/.git/hooks/nested.ts': '',
    'sub/worktree/.git': 'gitdir: ../../.git/worktrees/sub\n',
    'sub/worktree/main.ts': '',
  });
  const walker = new GlobWalker();
  const byName = (_dir: string, name: string) => name === '.git' || name === 'node_modules';
  const named = ['.git/hooks/*', '{.git,.husky}/hooks/*', 'sub/.git/**', 'node_modules/pkg/*'];
  for (const gitignore of [undefined, createGitignore(root)]) {
    const options = { cwd: root, dot: true, gitignore };
    assert.deepEqual(
      walker.globSync(['**/*.ts'], options),
      new Set(['.git/other.ts', 'node_modules/pkg/index.ts', 'sub/.git/hooks/nested.ts', 'sub/worktree/main.ts'])
    );
    assert.deepEqual(
      walker.globSync(named, options),
      new Set([
        '.git/hooks/pre-commit',
        '.husky/hooks/pre-commit',
        'node_modules/pkg/index.ts',
        'sub/.git/hooks/nested.ts',
      ])
    );
    for (const exclude of [byName, ['**/.git', '**/node_modules']]) {
      const inputs = { directories: new Set<string>(), files: new Set<string>(), missing: new Set<string>() };
      assert.deepEqual(
        walker.globSync(['**/*.ts'], { ...options, exclude, inputs }),
        new Set(['sub/worktree/main.ts'])
      );
      assert(!inputs.directories.has(join(root, '.git')));
      assert(!inputs.directories.has(join(root, 'sub/.git')));
      assert.deepEqual(walker.globSync(named, { ...options, exclude }), new Set(['.husky/hooks/pre-commit']));
    }
    assert.deepEqual(
      walker.globSync(['**/*.ts'], { ...options, exclude: ['!sub', 'node_modules'] }),
      new Set(['.git/other.ts', 'sub/.git/hooks/nested.ts', 'sub/worktree/main.ts'])
    );
  }
});

test('Directory-scoped brace patterns respect the picomatch length limit', () => {
  const pattern = `a/x.{ts,${'x'.repeat(picomatch.constants.MAX_LENGTH)}}`;
  assert.throws(() => new GlobWalker().globSync([pattern], { cwd }), /exceeds maximum allowed length/);
});

test('Escape a route directory once when it already contains glob escapes', () => {
  assert.equal(escapePath('a\\(b'), 'a\\(b');
  assert.equal(escapePath('app/(site)/[id]'), 'app/\\(site\\)/\\[id\\]');
});

test('Cache each exclusion callback against the listing it filters', () => {
  const cwd = resolve('fixtures/gitignore');
  const walker = new GlobWalker();
  const checked: string[] = [];
  const exclude = (dir: string, name: string) => {
    if (name !== 'keep.log') return false;
    checked.push(dir);
    return true;
  };
  const other = (_dir: string, name: string) => name === '.env.example';
  const gitignore = createGitignore(cwd);
  const patterns = ['.env*', '*.log'];
  assert.deepEqual(walker.globSync(patterns, { cwd, exclude }), new Set(['.env', '.env.example', 'debug.log']));
  const matches = walker.globSync(patterns, { cwd, gitignore, exclude });
  assert.deepEqual(matches, new Set(['.env.example']));
  matches.clear();
  assert.deepEqual(walker.globSync(patterns, { cwd, gitignore, exclude: other }), new Set(['keep.log']));
  assert.deepEqual(walker.globSync(patterns, { cwd }), new Set(['.env', '.env.example', 'debug.log', 'keep.log']));
  assert.deepEqual(walker.globSync(patterns, { cwd, gitignore, exclude }), new Set(['.env.example']));
  assert.deepEqual(walker.globSync(patterns, { cwd, exclude }), new Set(['.env', '.env.example', 'debug.log']));
  assert.deepEqual(checked, [cwd, cwd]);
});

const linkRoot = resolve('../../knip/fixtures/infra/glob-symlinks-out-of-scope/src');

test(
  'Exclude a directory link when following it or starting at its literal name',
  { skip: !lstatSync(join(linkRoot, 'linked')).isSymbolicLink() },
  () => {
    const walker = new GlobWalker();
    const exclude = (_dir: string, name: string) => name === 'linked';
    assert.deepEqual(walker.globSync(['linked/*.ts'], { cwd: linkRoot, exclude }), new Set());
    assert.deepEqual(walker.globSync(['**/*.ts'], { cwd: linkRoot, exclude }), new Set(['index.ts']));
    assert.deepEqual(walker.globSync(['linked/*.ts'], { cwd: linkRoot }), new Set(['linked/cherry.ts']));
  }
);

test(
  'A trailing globstar starts in its directory, like other patterns below it',
  { skip: !lstatSync(join(linkRoot, 'linked')).isSymbolicLink() },
  async t => {
    const walker = new GlobWalker();
    const unfollowed = { cwd: linkRoot, followSymbolicLinks: false };
    assert.deepEqual(walker.globSync(['linked/**/*'], unfollowed), new Set(['linked/cherry.ts']));
    assert.deepEqual(walker.globSync(['linked/**'], unfollowed), new Set(['linked/cherry.ts']));
    assert.deepEqual(walker.globSync(['linked/**', '*.ts'], unfollowed), new Set(['index.ts']));
    const root = await createTree(t, { src: '', 'lib/a.ts': '' });
    assert.deepEqual(walker.globSync(['src/**', 'lib/**'], { cwd: root }), new Set(['lib/a.ts']));
  }
);

test('Follow symbolic links unless disabled', { skip: !lstatSync(join(linkRoot, 'linked')).isSymbolicLink() }, () => {
  const walker = new GlobWalker();
  assert.deepEqual(walker.globSync(['**/*.ts'], { cwd: linkRoot }), new Set(['index.ts', 'linked/cherry.ts']));
  assert.deepEqual(walker.globSync(['**/*.ts'], { cwd: linkRoot, followSymbolicLinks: false }), new Set(['index.ts']));
});

test('A standalone glob applies Git ignore rules by default, from a boolean or an engine', async t => {
  const root = await createTree(t, {
    '.git/HEAD': '',
    '.gitignore': 'dist/\n',
    'dist/out.js': '',
    'src/index.js': '',
  });
  assert.deepEqual(globSync(['**/*.js'], { cwd: root }), new Set(['src/index.js']));
  assert.deepEqual(await glob(['**/*.js'], { cwd: root }), new Set(['src/index.js']));
  assert.deepEqual(
    globSync(['**/*.js', 'src/*.js'], { cwd: root, gitignore: false }),
    new Set(['dist/out.js', 'src/index.js'])
  );
  assert.deepEqual(globSync([], { cwd: root }), new Set());
  assert.deepEqual(globSync(['**/*.js'], { cwd: root, gitignore: true }), new Set(['src/index.js']));
  assert.deepEqual(globSync(['**/*.js'], { cwd: root, gitignore: createGitignore(root) }), new Set(['src/index.js']));
});

skipIfBun('A walk tells the engine which listed directories have a .gitignore', async t => {
  const root = await createTree(t, {
    '.git/HEAD': '',
    '.gitignore': '*.log\n',
    'src/.gitignore': 'gen/\n',
    'src/a.ts': '',
    'src/a.log': '',
    'src/gen/b.ts': '',
    'lib/c.ts': '',
  });
  const lstats = t.mock.method(fs, 'lstatSync');
  syncBuiltinESMExports();
  try {
    const walker = new GlobWalker();
    const gitignore = createGitignore(root);
    assert.deepEqual(walker.globSync(['**/*'], { cwd: root, gitignore }), new Set(['lib/c.ts', 'src/a.ts']));
    assert.deepEqual(gitignore.dir(join(root, 'src')).ruleFiles, [join(root, 'src/.gitignore')]);
    const probes = lstats.mock.calls.filter(call => String(call.arguments[0]).endsWith('/.gitignore'));
    assert.deepEqual(probes, []);
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
});

skipIfBun('Read a directory reached through several links once', async t => {
  const root = await createTree(t, { 'real/a/x.ts': '', 'real/y.ts': '' });
  fs.symlinkSync('real', join(root, 'l1'));
  fs.symlinkSync('real', join(root, 'l2'));
  const reads = t.mock.method(fs, 'readdirSync');
  syncBuiltinESMExports();
  try {
    const walker = new GlobWalker();
    const files = walker.globSync(['**/*.ts'], { cwd: root });
    assert.deepEqual(files, new Set(['l1/a/x.ts', 'l1/y.ts', 'l2/a/x.ts', 'l2/y.ts', 'real/a/x.ts', 'real/y.ts']));
    assert.deepEqual(walker.globSync(['l2/**/*.ts'], { cwd: root }), new Set(['l2/a/x.ts', 'l2/y.ts']));
    assert.equal(reads.mock.callCount(), 3);
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
});

test('Skip links back to an ancestor when cwd is reached through a link', async t => {
  const root = await createTree(t, { 'real/app/foo.json': '', 'real/self/inner/s.txt': '' });
  fs.symlinkSync('.', join(root, 'real/app/foo'), 'dir');
  fs.symlinkSync('..', join(root, 'real/self/inner/up'), 'dir');
  fs.symlinkSync('real', join(root, 'alias'), 'dir');
  const walker = new GlobWalker();
  for (const cwd of [join(root, 'real'), join(root, 'alias')]) {
    assert.deepEqual(walker.globSync(['app/**'], { cwd }), new Set(['app/foo.json']), cwd);
    assert.deepEqual(walker.globSync(['self/**'], { cwd }), new Set(['self/inner/s.txt']), cwd);
  }
});

test('Match case-insensitively when caseSensitiveMatch is false', async t => {
  const root = await createTree(t, {
    'src/Button.tsx': '',
    'src/button.test.ts': '',
    'src/Components/Card.tsx': '',
    'Docs/README.md': '',
    '.git/hooks/pre-commit': '',
    'package.json': '',
  });
  const walker = new GlobWalker();
  const nocase = { cwd: root, caseSensitiveMatch: false };
  assert.deepEqual(walker.globSync(['**/*button*'], { cwd: root }), new Set(['src/button.test.ts']));
  assert.deepEqual(walker.globSync(['**/*button*'], nocase), new Set(['src/Button.tsx', 'src/button.test.ts']));
  assert.deepEqual(walker.globSync(['src/BUTTON.tsx'], nocase), new Set(['src/Button.tsx']));
  assert.deepEqual(walker.globSync(['src/{BUTTON,x}.tsx'], nocase), new Set(['src/Button.tsx']));
  assert.deepEqual(walker.globSync(['**/readme.md'], { ...nocase, dot: true }), new Set(['Docs/README.md']));
  assert.deepEqual(walker.globSync(['src/*', '!**/*.TEST.ts'], nocase), new Set(['src/Button.tsx']));
  assert.deepEqual(walker.globSync(['src/BUTTON.tsx'], { cwd: root }), new Set());
  assert.deepEqual(walker.globSync(['SRC/*.tsx'], nocase), new Set(['src/Button.tsx']));
  assert.deepEqual(walker.globSync(['SRC/*.tsx', '*.json'], nocase), new Set(['package.json', 'src/Button.tsx']));
  assert.deepEqual(walker.globSync(['SRC/components/*.tsx'], nocase), new Set(['src/Components/Card.tsx']));
  assert.deepEqual(walker.globSync(['SRC/**/*.tsx', '!src/COMPONENTS'], nocase), new Set(['src/Button.tsx']));
  assert.deepEqual(
    walker.globSync(['SRC/*.tsx'], { ...nocase, absolute: true }),
    new Set([join(root, 'src/Button.tsx')])
  );
  assert.deepEqual(walker.globSync(['.GIT/hooks/*'], nocase), new Set(['.git/hooks/pre-commit']));
  assert.deepEqual(walker.globSync(['.GIT/**'], nocase), new Set(['.git/hooks/pre-commit']));
  for (const patterns of [['SRC/*.tsx'], ['SRC/*.tsx', '*.json'], ['.GIT/hooks/*']]) {
    assert.deepEqual(
      walker.globSync(patterns, { cwd: root }),
      new Set(patterns.includes('*.json') ? ['package.json'] : [])
    );
  }
});

const isCaseSensitiveFs = async (t: TestContext) => {
  const root = await createTree(t, { a: '' });
  return !fs.existsSync(join(root, 'A'));
};

test('Match every directory spelling case-insensitively on a case-sensitive file system', async t => {
  if (!(await isCaseSensitiveFs(t))) return t.skip('case-insensitive file system');
  const root = await createTree(t, { 'src/a.ts': '', 'SRC/b.ts': '', 'Src/lib/c.ts': '' });
  const walker = new GlobWalker();
  const nocase = { cwd: root, caseSensitiveMatch: false };
  assert.deepEqual(walker.globSync(['src/*.ts'], { cwd: root }), new Set(['src/a.ts']));
  assert.deepEqual(walker.globSync(['src/*.ts'], nocase), new Set(['SRC/b.ts', 'src/a.ts']));
  assert.deepEqual(walker.globSync(['SRC/**/*.ts'], nocase), new Set(['SRC/b.ts', 'Src/lib/c.ts', 'src/a.ts']));
});
