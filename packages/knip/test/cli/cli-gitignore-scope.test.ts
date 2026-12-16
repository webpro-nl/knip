import assert from 'node:assert/strict';
import { copyFile, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import test from 'node:test';
import { join } from '../../src/util/path.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';
import { exec } from '../helpers/exec.ts';

const unusedFiles = (cwd: string) => {
  const { stdout, stderr, status } = exec('knip --include files --reporter json --no-config-hints', { cwd });
  assert.equal(stderr, '');
  assert.equal(status, 1);
  return JSON.parse(stdout)
    .issues.map(({ file }: { file: string }) => file)
    .sort();
};

for (const repository of [false, true]) {
  test(`Apply ancestor rules below the selected directory ${repository ? 'inside' : 'outside'} a Git repository`, async t => {
    const root = await copyFixture('fixtures/infra/gitignore');
    t.after(() => rm(root, { recursive: true, force: true }));
    if (repository) await mkdir(join(root, '.git'));
    const cwd = join(root, 'packages/a');
    await copyFile(join(cwd, 'routes/page.ts'), join(cwd, 'routes/generated.ts'));
    await writeFile(join(root, '.gitignore'), 'packages/\npackages/a/routes/generated.ts\nroutes/page.ts\n');
    assert.deepEqual(unusedFiles(cwd), ['routes/page.ts']);
  });
}

test('Read a nested .gitignore outside the workspace directories of a monorepo', async t => {
  const cwd = await copyFixture('fixtures/infra/gitignore');
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await rename(join(cwd, 'packages/a/libs'), join(cwd, 'tools'));
  assert.deepEqual(unusedFiles(cwd), ['packages/a/routes/page.ts']);
  await writeFile(join(cwd, 'tools/.gitignore'), '');
  assert.deepEqual(unusedFiles(cwd), ['packages/a/routes/page.ts', 'tools/helper.ts']);
});
