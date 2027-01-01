import assert from 'node:assert/strict';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import test, { type TestContext } from 'node:test';
import { ProjectPrincipal } from '../../src/ProjectPrincipal.ts';
import { createSession } from '../../src/session/session.ts';
import type { WatchChange } from '../../src/util/watch.ts';
import { dirname, join } from '../../src/util/path.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';
import { createOptions } from '../helpers/create-options.ts';

const setup = async (t: TestContext, options: Parameters<typeof createOptions>[0] = {}) => {
  const cwd = await copyFixture('fixtures/session-entry-files');
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const loadSession = async () => createSession(await createOptions({ cwd, isSession: true, ...options }));
  const session = await loadSession();
  const init = t.mock.method(ProjectPrincipal.prototype, 'init');
  const unused = () => Object.keys(session.getIssues().issues.files).sort();
  const update = async (...events: WatchChange[][]) => {
    const before = init.mock.callCount();
    await Promise.all(events.map(changes => session.handleFileChanges(changes)));
    const rebuilds = init.mock.callCount() - before;
    const fresh = await loadSession();
    assert.deepEqual(session.getIssues().issues, fresh.getIssues().issues);
    return rebuilds;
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
  return { unused, update, add, remove };
};

test('a session picks up an added entry file', async t => {
  const { unused, update, add } = await setup(t);
  assert.deepEqual(unused(), ['helper.ts']);
  assert.equal(await update([await add('pages/home.ts')]), 1);
  assert.deepEqual(unused(), ['helper.ts']);
});

test('a session picks up an added file that is an entry through tsconfig.json', async t => {
  const { unused, update, add } = await setup(t, { isUseTscFiles: true });
  assert.equal(await update([await add('lib/added.ts')]), 1);
  assert.deepEqual(unused(), []);
});

test('a session reports an added file that is not an entry', async t => {
  const { unused, update, add } = await setup(t);
  assert.equal(await update([await add('lib/added.ts')]), 1);
  assert.deepEqual(unused(), ['helper.ts', 'lib/added.ts']);
});

test('a session reports a file that only a deleted file imported', async t => {
  const { unused, update, remove } = await setup(t);
  assert.equal(await update([await remove('pages/about.ts')]), 1);
  assert.deepEqual(unused(), ['greeting.ts', 'helper.ts']);
});

test('a session follows files that are added and deleted together', async t => {
  const { unused, update, add, remove } = await setup(t);
  const changes = [
    await add('pages/home.ts', "import { helper } from '../helper.ts';\nconsole.log(helper);\n"),
    await add('lib/added.ts'),
    await remove('pages/about.ts'),
  ];
  assert.equal(await update(changes), 1);
  assert.deepEqual(unused(), ['greeting.ts', 'lib/added.ts']);
});

test('a session follows a file that is deleted and written again with other contents', async t => {
  const { unused, update, add } = await setup(t);
  const added = await add('pages/about.ts', "import { helper } from '../helper.ts';\nconsole.log(helper);\n");
  assert.equal(await update([{ type: 'deleted', filePath: 'pages/about.ts' }, added]), 1);
  assert.deepEqual(unused(), ['greeting.ts']);
});

test('a session rebuilds for a deleted file outside the project patterns that is imported', async t => {
  const { update, remove } = await setup(t);
  assert.equal(await update([await remove('generated/client.ts')]), 1);
});

test('a session handles changes that are waiting in one rebuild', async t => {
  const { update, add } = await setup(t);
  assert.equal(await update([await add('generated/one.ts')], [await add('generated/two.ts')]), 1);
});

test('a session does not rebuild for an added file that no longer exists', async t => {
  const { update } = await setup(t);
  assert.equal(await update([{ type: 'added', filePath: 'pages/temporary.ts' }]), 0);
});

test('a session does not rebuild for a modified file', async t => {
  const { update, add } = await setup(t);
  await add('helper.ts');
  assert.equal(await update([{ type: 'modified', filePath: 'helper.ts' }]), 0);
});

test('a session does not rebuild for an added event on a known file', async t => {
  const { update, add } = await setup(t);
  assert.equal(await update([await add('helper.ts')]), 0);
  assert.equal(await update([{ type: 'added', filePath: 'generated/client.ts' }]), 0);
});

test('a session does not rebuild for files it does not analyze', async t => {
  const { update, add, remove } = await setup(t, { args: { 'no-gitignore': true } });
  assert.equal(await update([await add('styles.css')]), 0);
  assert.equal(await update([await remove('styles.css')]), 0);
  assert.equal(await update([await add('node_modules/package/index.js')]), 0);
});
