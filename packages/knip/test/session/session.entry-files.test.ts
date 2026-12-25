import assert from 'node:assert/strict';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import test, { type TestContext } from 'node:test';
import { ProjectPrincipal } from '../../src/ProjectPrincipal.ts';
import { createSession } from '../../src/session/session.ts';
import type { WatchChange } from '../../src/util/watch.ts';
import { dirname, join } from '../../src/util/path.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';
import { createOptions } from '../helpers/create-options.ts';

const setup = async (t: TestContext, isProduction = false) => {
  const cwd = await copyFixture('fixtures/session-entry-files');
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const loadSession = async () => createSession(await createOptions({ cwd, isSession: true, isProduction }));
  const session = await loadSession();
  const unused = () => Object.keys(session.getIssues().issues.files).sort();
  const update = async (changes: WatchChange[]) => {
    await session.handleFileChanges(changes);
    const fresh = await loadSession();
    assert.deepEqual(session.getIssues().issues, fresh.getIssues().issues);
  };
  const add = async (filePath: string, contents = 'export const added = 1;\n'): Promise<WatchChange> => {
    await mkdir(dirname(join(cwd, filePath)), { recursive: true });
    await writeFile(join(cwd, filePath), contents);
    return { type: 'added', filePath };
  };
  const remove = async (filePath: string): Promise<WatchChange> => {
    await rm(join(cwd, filePath));
    return { type: 'deleted', filePath };
  };
  return { session, unused, update, add, remove };
};

test('a session picks up an added file that matches an entry pattern', async t => {
  const { unused, update, add } = await setup(t);
  assert.deepEqual(unused(), ['helper.ts']);
  await update([await add('pages/home.ts')]);
  assert.deepEqual(unused(), ['helper.ts']);
  await update([await add('packages/client/routes/home.ts')]);
  assert.deepEqual(unused(), ['helper.ts']);
});

test('a session picks up an added file that matches a package.json exports pattern', async t => {
  const { unused, update, add } = await setup(t);
  await update([await add('src/features/login.ts')]);
  await update([await add('styles/theme.ts')]);
  assert.deepEqual(unused(), ['helper.ts']);
});

test('a session picks up an added file that matches a plugin entry pattern', async t => {
  const { unused, update, add } = await setup(t);
  await update([await add('checks/helper.test.ts')]);
  await update([await add('packages/client/app/routes/home.ts')]);
  await update([await add('packages/client/helper.spec.ts')]);
  await update([await add('packages/client/lib/client.ts')]);
  assert.deepEqual(unused(), ['helper.ts']);
});

test('a session picks up an added file that matches an entry pattern in production mode', async t => {
  const { unused, update, add } = await setup(t, true);
  await update([await add('pages/home.ts')]);
  await update([await add('tools/release.ts')]);
  assert.deepEqual(unused(), ['helper.ts', 'scripts/build.ts', 'src/serve.ts']);
});

test('a session reports added files that match no entry pattern without a rebuild', async t => {
  const { session, unused, add } = await setup(t);
  const init = t.mock.method(ProjectPrincipal.prototype, 'init');
  await session.handleFileChanges([
    await add('lib/other.ts'),
    await add('pages/_layout.ts'),
    await add('pages/drafts/home.ts'),
    await add('styles/internal/reset.ts'),
  ]);
  assert.deepEqual(unused(), [
    'helper.ts',
    'lib/other.ts',
    'pages/_layout.ts',
    'pages/drafts/home.ts',
    'styles/internal/reset.ts',
  ]);
  assert.equal(init.mock.callCount(), 0);
});

test('a session does not rebuild for an event on a file that is already an entry', async t => {
  const { session, unused, add } = await setup(t);
  await session.handleFileChanges([await add('pages/home.ts')]);
  const init = t.mock.method(ProjectPrincipal.prototype, 'init');
  await session.handleFileChanges([await add('pages/home.ts', 'export const saved = 1;\n')]);
  assert.deepEqual(unused(), ['helper.ts']);
  assert.equal(init.mock.callCount(), 0);
});

test('a session picks up a script file that is deleted and added again', async t => {
  const { unused, update, add, remove } = await setup(t);
  await update([await remove('scripts/build.ts')]);
  await update([await add('scripts/build.ts')]);
  assert.deepEqual(unused(), ['helper.ts']);
  await update([await remove('scripts/build.ts')]);
  await update([await add('pages/home.ts')]);
  await update([await add('scripts/build.ts')]);
  assert.deepEqual(unused(), ['helper.ts']);
});

test('a session picks up the index file of a directory that a script runs', async t => {
  const { unused, update, add } = await setup(t);
  await update([await add('scripts/release/index.js')]);
  assert.deepEqual(unused(), ['helper.ts']);
});

test('a session picks up the source file of a build output that a script runs', async t => {
  const { unused, update, add, remove } = await setup(t);
  await update([await remove('src/serve.ts')]);
  await update([await add('src/serve.ts')]);
  assert.deepEqual(unused(), ['helper.ts']);
});

test('a session keeps a file that is only used as a type when an unrelated file is added or deleted', async t => {
  const { session, unused, update, add, remove } = await setup(t);
  await update([await add('pages/home.ts', "export const home = (value: import('../helper.ts').Helper) => value;\n")]);
  await session.handleFileChanges([await add('lib/other.ts')]);
  assert.deepEqual(unused(), ['lib/other.ts']);
  await session.handleFileChanges([await remove('lib/other.ts')]);
  assert.deepEqual(unused(), []);
});

test('a session picks up files that a plugin configuration refers to', async t => {
  const { unused, update, add, remove } = await setup(t);
  await update([await add('packages/client/config/environment.ts')]);
  await update([await add('packages/client/polyfills.ts')]);
  await update([await remove('packages/client/setup.ts')]);
  await update([await add('packages/client/setup.ts')]);
  assert.deepEqual(unused(), ['helper.ts']);
});

test('a session follows entry files that are added and deleted together', async t => {
  const { unused, update, add, remove } = await setup(t);
  await update([
    await add('pages/home.ts', "import { helper } from '../helper.ts'; console.log(helper);\n"),
    await add('pages/about.ts'),
    await add('lib/other.ts'),
  ]);
  assert.deepEqual(unused(), ['lib/other.ts']);
  await update([await remove('pages/home.ts'), await remove('lib/other.ts')]);
  assert.deepEqual(unused(), ['helper.ts']);
  await update([await add('pages/home.ts')]);
  assert.deepEqual(unused(), ['helper.ts']);
});
