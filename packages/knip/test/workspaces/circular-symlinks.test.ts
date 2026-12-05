import assert from 'node:assert/strict';
import { lstatSync } from 'node:fs';
import { symlink } from 'node:fs/promises';
import test from 'node:test';
import { _syncGlob } from '../../src/util/glob.ts';
import mapWorkspaces from '../../src/util/map-workspaces.ts';
import { join } from '../../src/util/path.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';
import { resolve } from '../helpers/resolve.ts';

test('syncGlob should not traverse circular symlinks', () => {
  const cwd = resolve('fixtures/workspaces/circular-symlinks/packages/lib-a');
  const files = _syncGlob({ patterns: ['./**/*.ts'], cwd: cwd });

  assert.deepEqual(files, new Set([join(cwd, 'index.ts')]));
});

test(
  'Workspace discovery preserves aliases and skips symlinks to an ancestor or the same directory',
  {
    skip: !lstatSync(
      resolve('fixtures/workspaces/circular-symlinks/packages/lib-a/node_modules/@fixtures/lib-b')
    ).isSymbolicLink(),
  },
  async () => {
    const cwd = await copyFixture('fixtures/workspaces/circular-symlinks');
    await symlink('..', join(cwd, 'packages/lib-a/up'), 'dir');
    await symlink('.', join(cwd, 'packages/lib-b/self'), 'dir');
    await symlink('lib-b', join(cwd, 'packages/alias-b'), 'dir');
    await symlink('lib-b', join(cwd, 'packages/another-b'), 'dir');
    const [packages] = await mapWorkspaces(cwd, ['packages/**']);
    assert.deepEqual([...packages.keys()].sort(), [
      'packages/alias-b',
      'packages/another-b',
      'packages/lib-a',
      'packages/lib-b',
    ]);
  }
);
