import assert from 'node:assert/strict';
import nodeFs from 'node:fs';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { createGitignore, getGitRoot, glob, globSync, GlobWalker, type FileSystemAdapter } from '../src/index.ts';
import { join, toPosix } from '../src/path.ts';
import { createTree } from './fixtures.ts';

const cwd = toPosix(path.resolve('/virtual/project'));

class MountedFs implements FileSystemAdapter {
  root: string;
  reads = 0;

  constructor(root: string) {
    this.root = root;
  }

  private real(path: string) {
    return path.startsWith(cwd) ? this.root + path.slice(cwd.length) : path;
  }

  readdirSync(path: string, options: { withFileTypes: true }) {
    this.reads++;
    return nodeFs.readdirSync(this.real(path), options);
  }

  readdir(path: string, options: { withFileTypes: true }, callback: Parameters<FileSystemAdapter['readdir']>[2]) {
    nodeFs.readdir(this.real(path), options, callback);
  }

  statSync(path: string, options: { throwIfNoEntry: false }) {
    return nodeFs.statSync(this.real(path), options);
  }

  lstatSync(path: string, options: { throwIfNoEntry: false }) {
    return nodeFs.lstatSync(this.real(path), options);
  }

  realpathSync(path: string) {
    return cwd + nodeFs.realpathSync(this.real(path)).slice(this.root.length);
  }

  readFileSync(path: string, options: { encoding: 'utf8' }) {
    return nodeFs.readFileSync(this.real(path), options);
  }
}

const mount = async (t: TestContext, files: Record<string, string>, links: Record<string, string> = {}) => {
  const root = await createTree(t, files);
  for (const name in links) nodeFs.symlinkSync(links[name], join(root, name), 'dir');
  return new MountedFs(root);
};

const files = {
  '.git/HEAD': 'ref: refs/heads/main\n',
  '.git/info/exclude': 'local\n',
  '.gitignore': 'dist\nbuild/\n',
  'src/a.ts': '',
  'src/nested/.gitignore': '*.gen.ts\n',
  'src/nested/c.ts': '',
  'src/nested/d.gen.ts': '',
  'build/x.ts': '',
  'dist/out.ts': '',
  'local/e.ts': '',
};

test('A custom fs serves the listings and ignore files of a glob', async t => {
  const fs = await mount(t, files);
  const kept = new Set(['src/a.ts', 'src/nested/c.ts']);
  const all = new Set([
    'src/a.ts',
    'src/nested/c.ts',
    'src/nested/d.gen.ts',
    'build/x.ts',
    'dist/out.ts',
    'local/e.ts',
  ]);

  assert.deepEqual(globSync(['**/*.ts'], { cwd, fs, gitignore: false }), all);
  assert.deepEqual(globSync(['**/*.ts'], { cwd, fs, gitignore: true }), kept);
  assert.deepEqual(await glob(['**/*.ts'], { cwd, fs, gitignore: true }), kept);

  const gitignore = createGitignore(cwd, { fs });
  assert.deepEqual(new GlobWalker({ fs }).globSync(['**/*.ts'], { cwd, gitignore }), kept);
  assert.deepEqual(await new GlobWalker({ fs }).glob(['**/*.ts'], { cwd, gitignore }), kept);
});

test('A custom fs serves point queries and the repository root', async t => {
  const fs = await mount(t, files);
  const gitignore = createGitignore(`${cwd}/src`, { fs });
  assert.equal(gitignore.root, cwd);
  assert.equal(getGitRoot(`${cwd}/src/nested`, { fs }), cwd);
  assert.equal(gitignore.isIgnored(`${cwd}/build`), true);
  assert.equal(gitignore.isIgnored(`${cwd}/src/nested/d.gen.ts`), true);
  assert.equal(gitignore.isIgnored(`${cwd}/src/a.ts`), false);
});

test('A custom fs is asked for .git at the file system root by its exact path', async t => {
  const fs = await mount(t, {});
  const root = toPosix(path.resolve('/'));
  const asked: string[] = [];
  fs.statSync = path => {
    asked.push(path);
    return undefined;
  };
  getGitRoot(cwd, { fs });
  assert.deepEqual(asked, [`${root}virtual/project/.git`, `${root}virtual/.git`, `${root}.git`]);
});

test('A custom fs resolves symbolic links', async t => {
  const fs = await mount(t, { 'real/x.ts': '', 'real/sub/y.ts': '' }, { alias: 'real', 'real/sub/up': '..' });
  const followed = new Set(['real/x.ts', 'real/sub/y.ts', 'alias/x.ts', 'alias/sub/y.ts']);
  assert.deepEqual(new GlobWalker({ fs }).globSync(['**/*.ts'], { cwd }), followed);
  assert.deepEqual(await new GlobWalker({ fs }).glob(['**/*.ts'], { cwd }), followed);
  assert.deepEqual(
    new GlobWalker({ fs }).globSync(['**/*.ts'], { cwd, followSymbolicLinks: false }),
    new Set(['real/x.ts', 'real/sub/y.ts'])
  );
});

test('A custom fs serves the .git file and commondir of a linked worktree', async t => {
  const fs = await mount(t, {
    '.git': 'gitdir: .gitdir/worktrees/wt\n',
    '.gitdir/worktrees/wt/commondir': '../..\n',
    '.gitdir/info/exclude': 'local\n',
    'src/a.ts': '',
    'local/e.ts': '',
  });
  assert.deepEqual(globSync(['**/*.ts'], { cwd, fs, gitignore: true }), new Set(['src/a.ts']));
});

test('A custom fs resolves a linked starting directory to its listing', async t => {
  const fs = await mount(t, { 'real/x.ts': '' }, { alias: 'real' });
  const walker = new GlobWalker({ fs });
  assert.deepEqual(walker.globSync(['real/*.ts'], { cwd }), new Set(['real/x.ts']));
  const reads = fs.reads;
  assert.deepEqual(walker.globSync(['alias/*.ts'], { cwd }), new Set(['alias/x.ts']));
  assert.equal(fs.reads, reads);
});

test('A custom fs confirms the cwd for the dot pattern', async t => {
  const fs = await mount(t, { 'src/a.ts': '' });
  assert.deepEqual(new GlobWalker({ fs }).globSync(['.'], { cwd, onlyDirectories: true }), new Set(['.']));
});
