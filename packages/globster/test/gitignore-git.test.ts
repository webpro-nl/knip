import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import test from 'node:test';
import { createGitignore, getGitRoot, type Gitignore } from '../src/gitignore.ts';
import { join } from '../src/path.ts';
import { createTree, resolve } from './fixtures.ts';

type Entry = { path: string; isDir: boolean; isListedIgnored: boolean };

const listed = new Map<string, boolean>();

const crawl = (gitignore: Gitignore, cwd: string, dir = '', paths: Entry[] = []) => {
  const entries = readdirSync(join(cwd, dir), { withFileTypes: true });
  listed.set(
    join(cwd, dir),
    entries.some(entry => entry.name === '.gitignore' && entry.isFile())
  );
  const node = gitignore.dir(join(cwd, dir));
  for (const entry of entries) {
    if (entry.name === '.git') continue;
    const path = dir ? `${dir}/${entry.name}` : entry.name;
    paths.push({ path, isDir: entry.isDirectory(), isListedIgnored: node.isIgnored(entry.name, entry.isDirectory()) });
    if (entry.isDirectory()) crawl(gitignore, cwd, path, paths);
  }
  return paths;
};

const args = '-c core.excludesFile= -c core.ignorecase=false check-ignore --no-index -v -n -z --stdin'.split(' ');

const getGitIgnored = (cwd: string, paths: string[]) => {
  const output = execFileSync('git', args, { cwd, input: paths.join('\0'), encoding: 'utf8' });
  const fields = output.split('\0');
  const ignored = new Set<string>();
  for (let i = 0; i + 3 < fields.length; i += 4) if (fields[i] && fields[i + 2][0] !== '!') ignored.add(fields[i + 3]);
  return ignored;
};

const checkSyntax = (cwd: string, paths: string[]) => {
  const expected = getGitIgnored(cwd, paths);
  const { isIgnored } = createGitignore(getGitRoot(cwd));
  for (const path of paths) assert.equal(isIgnored(join(cwd, path), false), expected.has(path), JSON.stringify(path));
};

test('Git POSIX character classes', () => {
  const paths = ['alpha-é.txt', 'digit-٣.txt', 'unknown-x].txt'];
  const classes = 'alnum alpha blank cntrl digit graph lower print punct space upper xdigit mixed negated unknown';
  for (const name of classes.split(' ')) {
    for (const char of ['a', 'Z', '7', 'f', '-', ' ', '\t', '\v', '\f', '\x7f']) paths.push(`${name}-${char}.txt`);
  }
  checkSyntax(resolve('fixtures/gitignore-syntax/posix'), paths);
});

test('Git slash in a bracket expression anchors the pattern without splitting the segment', () => {
  checkSyntax(resolve('fixtures/gitignore-syntax'), [
    'axb',
    'other/axb',
    'a/b',
    'src/example.ts',
    'src/nested/example.ts',
    'src/class-3.txt',
    'src/class-x.txt',
    'src/class-/.txt',
    'src/dir]/out',
    'src/dir/out',
    'lit[/file',
    'src/malformed[abc/path',
  ]);
});

test('Git wildcards match line breaks in filenames', () => {
  const paths = ['one\nbyte', 'one\rbyte', 'one\n\nbyte'];
  for (const char of ['\n', '\r', '\u2028', '\u2029']) {
    paths.push(`root/a${char}b`, `left${char}right`, `dir${char}name/entry`, `other/a${char}b`);
  }
  checkSyntax(resolve('fixtures/gitignore-syntax/line-breaks'), paths);
});

test('Git trims unquoted trailing spaces after backslashes', { skip: process.platform === 'win32' }, async t => {
  const rules = ['plain   ', 'one/\\  ', 'two/\\\\ ', 'three/\\\\\\  ', 'a\\\\ ', 'a\\\\ b'];
  const cwd = await createTree(t, { '.gitignore': rules.join('\n') });
  execFileSync('git', ['init', '-q', '--template='], { cwd });
  checkSyntax(cwd, [
    'plain',
    'plain ',
    'one/ ',
    'one/  ',
    'two/\\',
    'two/\\ ',
    'three/\\ ',
    'three/\\',
    'a\\',
    'a\\ b',
  ]);
});

const fixtures = [
  'fixtures/gitignore',
  'fixtures/gitignore/dist',
  'fixtures/gitignore-syntax',
  '../../knip/fixtures/glob',
  '../../knip/fixtures/infra/gitignore',
  '../../knip/fixtures/infra/gitignore-mixed-patterns',
  '../../knip/fixtures/infra/gitignore-negated-basename',
  '../../knip/fixtures/infra/gitignore-negated-compiler',
  '../../knip/fixtures/infra/gitignore-nested-negation',
  '../../knip/fixtures/infra/gitignore-star-negation',
  '../../knip/fixtures/infra/gitignore-static-entry',
];

for (const fixture of fixtures) {
  test(`createGitignore matches git check-ignore (${fixture})`, () => {
    const cwd = resolve(fixture);
    const root = getGitRoot(cwd);
    const entries = crawl(createGitignore(root, { hasGitignore: dir => listed.get(dir) }), cwd);
    const gitIgnored = getGitIgnored(
      cwd,
      entries.map(entry => entry.path)
    );
    const { isIgnored } = createGitignore(root);
    const mismatches: string[] = [];
    for (const { path, isDir, isListedIgnored } of entries) {
      const expected = gitIgnored.has(path);
      const actual = [isListedIgnored, isIgnored(join(cwd, path), isDir), isIgnored(join(cwd, path))];
      if (actual.some(value => value !== expected)) mismatches.push(`${expected ? 'ignored' : 'included'}: ${path}`);
    }
    assert.ok(entries.length > 0);
    assert.deepEqual(mismatches, []);
  });
}
