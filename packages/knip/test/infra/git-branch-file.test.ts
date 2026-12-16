import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/infra/git-branch-file');
const gitLogsDir = resolve('fixtures/infra/git-branch-file/.git/logs/refs/heads/don');

test('Ignore Git branch files and unresolved imports of Git metadata', async () => {
  mkdirSync(gitLogsDir, { recursive: true });
  copyFileSync(resolve('fixtures/infra/git-branch-file/index.ts'), `${gitLogsDir}/feature.ts`);

  try {
    const options = await createOptions({ cwd });
    const { issues } = await main(options);

    assert.equal(Object.keys(issues.files).length, 0);
    assert.deepEqual(issues.unresolved, {});
  } finally {
    rmSync(resolve('fixtures/infra/git-branch-file/.git'), { recursive: true, force: true });
  }
});
