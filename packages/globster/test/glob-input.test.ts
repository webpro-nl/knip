import assert from 'node:assert/strict';
import test from 'node:test';
import { createGitignore, getGitRoot } from '../src/gitignore.ts';
import { escapePath, globSync, GlobWalker, type GlobOptions } from '../src/glob-walker.ts';
import { join } from '../src/path.ts';
import { createTree } from './fixtures.ts';

test('Reject patterns that are not an array and a cwd that is not an absolute path', async t => {
  const root = await createTree(t, { 'a.js': '' });
  const walker = new GlobWalker();
  assert.throws(() => walker.globSync('*.js' as unknown as string[], { cwd: root }), TypeError);
  assert.throws(() => walker.globSync(['*.js'], { cwd: 'src' }), TypeError);
  assert.throws(() => walker.globSync(['*.js'], {} as GlobOptions), TypeError);
  assert.throws(() => globSync(['*.js'], { cwd: '.', gitignore: true }), TypeError);
  assert.throws(() => createGitignore('src'), TypeError);
  assert.throws(() => getGitRoot('src'), TypeError);
});

test('A trailing slash on cwd yields the same results and Git ignore rules', async t => {
  const root = await createTree(t, {
    '.git/info/exclude': 'secret.js\n',
    '.gitignore': '*.log\n/src/gen.js\n',
    'src/a.js': '',
    'src/b.log': '',
    'src/gen.js': '',
    'src/secret.js': '',
    'src/sub/c.log': '',
  });
  assert.deepEqual(globSync(['**/*'], { cwd: `${root}/`, gitignore: true }), new Set(['src/a.js']));
  assert.deepEqual(globSync(['*'], { cwd: `${root}/src/`, gitignore: true }), new Set(['a.js']));
  assert.deepEqual(globSync(['src/a.*'], { cwd: `${root}/`, absolute: true }), new Set([`${root}/src/a.js`]));
  const gitignore = createGitignore(`${root}/`);
  assert.equal(gitignore.root, root);
  assert.equal(gitignore.isIgnored(`${root}/src/sub/c.log`), true);
  assert.equal(getGitRoot(`${root}/src/`), root);
});

test('Normalize dot segments and repeated slashes in absolute patterns', async t => {
  const root = await createTree(t, { 'a.js': '', 'proj/p.js': '', 'lib/x.js': '', 'lib/node_modules/m.js': '' });
  const walker = new GlobWalker();
  assert.deepEqual(walker.globSync([`${root}/./a.js`], { cwd: root }), new Set(['a.js']));
  assert.deepEqual(walker.globSync([`${root}/proj/../*.js`], { cwd: root }), new Set(['a.js']));
  assert.deepEqual(walker.globSync([`${root}/proj//*.js`], { cwd: root }), new Set(['proj/p.js']));
  assert.deepEqual(
    walker.globSync([`${root}/./lib/**/*`, `!${root}/./lib/node_modules/**/*`], { cwd: root }),
    new Set(['lib/x.js'])
  );
  assert.deepEqual(walker.globSync([`${root}/./a.js`], { cwd: root, absolute: true }), new Set([`${root}/a.js`]));
});

test('A globstar pattern above cwd matches what lies below its base', async t => {
  const root = await createTree(t, { 'a.js': '', 'lib/x.js': '', 'lib/sub/s.js': '', 'proj/p.js': '' });
  const cwd = join(root, 'proj');
  const expected = new Set(['../a.js', '../lib/sub/s.js', '../lib/x.js', 'p.js']);
  assert.deepEqual(globSync(['../**'], { cwd }), expected);
  assert.deepEqual(globSync([`${root}/**`], { cwd }), expected);
  assert.deepEqual(globSync(['../../**/x.js'], { cwd: join(root, 'lib/sub') }), new Set(['../x.js']));
});

test('Return one path per file when a pattern above cwd reaches into it', async t => {
  const root = await createTree(t, { 'a/a.txt': '', 'a/b.txt': '', 'b/c.txt': '' });
  const cwd = join(root, 'a');
  assert.deepEqual(globSync(['*.txt', '../a/*.txt', '../**/a.txt'], { cwd }), new Set(['a.txt', 'b.txt']));
  assert.deepEqual(globSync(['../**/*.txt', '../a/*.txt'], { cwd }), new Set(['../b/c.txt', 'a.txt', 'b.txt']));
  assert.deepEqual(globSync(['../*'], { cwd, onlyDirectories: true }), new Set(['../b/', '.']));
});

test('Strip an escaped cwd from absolute patterns', async t => {
  const root = await createTree(t, { 'P (x)/f.txt': '', 'P (x)/sub/g.txt': '' });
  const cwd = join(root, 'P (x)');
  assert.deepEqual(globSync([`${escapePath(cwd)}/*.txt`], { cwd }), new Set(['f.txt']));
  assert.deepEqual(globSync(['*.txt', `${escapePath(cwd)}/**/*.txt`], { cwd }), new Set(['f.txt', 'sub/g.txt']));
});

test('A leading exclamation mark left by normalizing a pattern is literal', async t => {
  const root = await createTree(t, { '!bang/a.txt': '', 'x/b.txt': '' });
  assert.deepEqual(globSync([`${root}/!bang/a.txt`], { cwd: root }), new Set(['!bang/a.txt']));
  assert.deepEqual(globSync(['./!bang/a.txt'], { cwd: root }), new Set(['!bang/a.txt']));
  assert.deepEqual(globSync([`${root}/!bang/*.txt`], { cwd: root }), new Set(['!bang/a.txt']));
  assert.deepEqual(globSync(['**/*.txt', `!${root}/!bang/**`], { cwd: root }), new Set(['x/b.txt']));
  assert.deepEqual(globSync([`${root}/!(x)/*.txt`], { cwd: root }), new Set(['!bang/a.txt']));
});

test('A pattern with a trailing slash matches directories only, an exclusion with one also files', async t => {
  const root = await createTree(t, { dist: '', 'distdir/d.js': '', 'src/x.ts': '', 'src/foo/y.ts': '' });
  assert.deepEqual(globSync(['*/'], { cwd: root }), new Set());
  assert.deepEqual(globSync(['dist/', '*.ts', 'src/*'], { cwd: root }), new Set(['src/x.ts']));
  assert.deepEqual(globSync(['*/'], { cwd: root, onlyDirectories: true }), new Set(['distdir/', 'src/']));
  assert.deepEqual(globSync(['src/*/'], { cwd: root, onlyDirectories: true }), new Set(['src/foo/']));
  assert.deepEqual(globSync(['*', '!dist/'], { cwd: root }), new Set());
});
