import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import test from 'node:test';
import { _dirGlob, _glob, _syncGlob, resetGlobs } from '../../src/util/glob.ts';
import mapWorkspaces from '../../src/util/map-workspaces.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';

const skipIfBun = typeof Bun !== 'undefined' ? test.skip : test;

skipIfBun('Read repository rules once across glob bases and skip Git metadata when helpers omit gitignore', async t => {
  const root = await copyFixture('fixtures/infra/gitignore-mixed-patterns');
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(`${root}/.git`);
  const directories: string[] = [];
  for (let i = 0; i < 20; i++) {
    const cwd = `${root}/package-${i}`;
    await mkdir(cwd);
    await writeFile(`${cwd}/entry.ts`, '');
    directories.push(cwd);
  }

  const reads = t.mock.method(fs, 'readFileSync');
  const stats = t.mock.method(fs, 'statSync');
  const lstats = t.mock.method(fs, 'lstatSync');
  syncBuiltinESMExports();
  try {
    const runQueries = (gitignore: boolean) => {
      for (let i = 0; i < 3; i++) {
        for (const cwd of directories) {
          assert.deepEqual(_syncGlob({ cwd, patterns: '*.ts', gitignore }), new Set([`${cwd}/entry.ts`]));
        }
      }
    };
    resetGlobs(root, true);
    runQueries(true);
    const rootReads = reads.mock.calls.filter(call => call.arguments[0] === `${root}/.gitignore`).length;

    const disabledStats: number[] = [];
    for (const runGitignore of [true, false]) {
      stats.mock.resetCalls();
      lstats.mock.resetCalls();
      resetGlobs(root, runGitignore);
      runQueries(false);
      _glob({ cwd: directories[0], patterns: ['*.ts'], gitignore: false });
      _dirGlob({ cwd: directories[1], patterns: ['*'] });
      await mapWorkspaces(directories[2], ['*']);
      disabledStats.push(stats.mock.callCount() + lstats.mock.callCount());
    }
    assert.deepEqual({ rootReads, disabledStats }, { rootReads: 1, disabledStats: [0, 0] });
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
});
