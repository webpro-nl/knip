import assert from 'node:assert/strict';
import { writeFileSync, unlinkSync } from 'node:fs';
import { appendFile, copyFile, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { test } from 'node:test';
import { main } from '../../src/index.ts';
import { createSession } from '../../src/session/session.ts';
import type { Issues } from '../../src/types/issues.ts';
import { join } from '../../src/util/path.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/session');

test('a changed importer discovers files added since the session started', async t => {
  const cwd = await copyFixture('fixtures/imports/import-meta-glob');
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const session = await createSession(await createOptions({ cwd, isSession: true, args: { cache: true } }));
  const unused = () => Object.keys(session.getIssues().issues.files).sort();
  assert.deepEqual(unused(), ['animals/cat.ts']);
  await writeFile(join(cwd, 'animals/bird.ts'), 'export {};\n');
  await session.handleFileChanges([{ type: 'added', filePath: 'animals/bird.ts' }]);
  assert.deepEqual(unused(), ['animals/cat.ts']);
  await appendFile(join(cwd, 'index.ts'), '\n');
  await session.handleFileChanges([{ type: 'modified', filePath: 'index.ts' }]);
  assert.deepEqual(unused(), ['animals/cat.ts']);
});

test('a session with a filled cache follows a target that is shadowed and restored', async t => {
  const cwd = await copyFixture('fixtures/imports/forward-imports');
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const index = join(cwd, 'target/index.ts');
  const target = join(cwd, 'target.ts');
  await mkdir(join(cwd, 'target'));
  await rename(target, index);
  await main(await createOptions({ cwd, args: { cache: true } }));
  const session = await createSession(await createOptions({ cwd, isSession: true, args: { cache: true } }));
  const unused = () =>
    Object.entries(session.getIssues().issues.exports).map(([file, issues]) => [file, ...Object.keys(issues)]);
  assert.deepEqual(unused(), [['target/index.ts', 'unused']]);
  await copyFile(index, target);
  await session.handleFileChanges([{ type: 'added', filePath: 'target.ts' }]);
  assert.deepEqual(unused(), [['target.ts', 'unused']]);
  await rm(target);
  await session.handleFileChanges([{ type: 'deleted', filePath: 'target.ts' }]);
  assert.deepEqual(unused(), [['target/index.ts', 'unused']]);
});

const getUnusedFilePaths = (issues: Issues) =>
  Object.values(issues.files).flatMap(issue => Object.values(issue).map(i => i.filePath));

const cleanup = (filePaths: string[]) => {
  for (const filePath of filePaths) {
    try {
      unlinkSync(filePath);
    } catch {}
  }
};

test('ignores added file without compiler outside project glob', async () => {
  const options = await createOptions({ cwd, isSession: true });
  const session = await createSession(options);

  const cssFilePath = join(cwd, 'style.css');
  writeFileSync(cssFilePath, 'body { color: red; }');

  try {
    await session.handleFileChanges([{ type: 'added', filePath: cssFilePath }]);

    const unusedFiles = getUnusedFilePaths(session.getIssues().issues);
    assert.ok(!unusedFiles.includes(cssFilePath), 'CSS file should not be reported as unused');
  } finally {
    cleanup([cssFilePath]);
  }
});

test('reports added MDX file when compiler is enabled', async () => {
  const options = await createOptions({ cwd, isSession: true });
  const session = await createSession(options);

  const mdFilePath = join(cwd, 'notes.mdx');
  writeFileSync(mdFilePath, '# Notes');

  try {
    await session.handleFileChanges([{ type: 'added', filePath: mdFilePath }]);

    const unusedFiles = getUnusedFilePaths(session.getIssues().issues);
    assert.ok(unusedFiles.includes(mdFilePath), 'MDX file with compiler should be reported as unused');
  } finally {
    cleanup([mdFilePath]);
  }
});

test('handles modified non-project files gracefully', async () => {
  const options = await createOptions({ cwd, isSession: true });
  const session = await createSession(options);

  const cssFilePath = join(cwd, 'style.css');
  writeFileSync(cssFilePath, 'body { color: red; }');

  try {
    const result = await session.handleFileChanges([{ type: 'modified', filePath: cssFilePath }]);
    assert.ok(result === undefined || typeof result === 'object', 'should not throw for non-project modified files');
  } finally {
    cleanup([cssFilePath]);
  }
});

test('reports a declaration file once its JavaScript file is no longer imported', async t => {
  const cwd = await copyFixture('fixtures/types/dts-sibling');
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const session = await createSession(await createOptions({ cwd, isSession: true, isUseTscFiles: false }));
  const unused = () => Object.keys(session.getIssues().issues.files).sort();
  assert.deepEqual(unused(), ['lib/owl.d.ts', 'lib/owl.js']);
  await writeFile(
    join(cwd, 'src/index.ts'),
    "import '../lib/dog.mjs';\nimport '../lib/emu.js';\nimport '../lib/fox.cjs';\nimport '../lib/gnu.jsx';\nimport '../lib/hen.js';\nimport '../lib/kinds';\n"
  );
  await session.handleFileChanges([{ type: 'modified', filePath: 'src/index.ts' }]);
  assert.deepEqual(unused(), ['lib/cat.d.ts', 'lib/cat.js', 'lib/owl.d.ts', 'lib/owl.js']);
});
