import assert from 'node:assert/strict';
import test from 'node:test';
import {
  matchWorkspacesByDirGlob,
  matchWorkspacesByPkgName,
  parseWorkspaceSelector,
} from '../../src/util/workspace-selectors.ts';

test('parseWorkspaceSelector: negated package name', () => {
  const selector = parseWorkspaceSelector('!@myorg/pkg', '/test/cwd');
  assert.equal(selector.type, 'pkg-name');
  assert.equal(selector.pattern, '@myorg/pkg');
  assert.equal(selector.isNegated, true);
});

test('parseWorkspaceSelector: negated directory glob', () => {
  const selector = parseWorkspaceSelector('!./apps/*', '/test/cwd');
  assert.equal(selector.type, 'dir-glob');
  assert.equal(selector.pattern, 'apps/*');
  assert.equal(selector.isNegated, true);
});

test('parseWorkspaceSelector: negated directory path', () => {
  const selector = parseWorkspaceSelector('!apps/web', '/test/cwd');
  assert.equal(selector.type, 'dir-path');
  assert.equal(selector.pattern, 'apps/web');
  assert.equal(selector.isNegated, true);
});

test('parseWorkspaceSelector: directory glob', () => {
  const selector = parseWorkspaceSelector('./apps/*', '/test/cwd');
  assert.equal(selector.type, 'dir-glob');
  assert.equal(selector.pattern, 'apps/*');
  assert.equal(selector.isNegated, false);
});

test('parseWorkspaceSelector: package name', () => {
  const selector = parseWorkspaceSelector('@myorg/pkg', '/test/cwd');
  assert.equal(selector.type, 'pkg-name');
  assert.equal(selector.pattern, '@myorg/pkg');
  assert.equal(selector.isNegated, false);
});

test('parseWorkspaceSelector: package name with glob', () => {
  const selector = parseWorkspaceSelector('@myorg/*', '/test/cwd');
  assert.equal(selector.type, 'pkg-name');
  assert.equal(selector.pattern, '@myorg/*');
  assert.equal(selector.isNegated, false);
});

test('matchWorkspacesByPkgName: exact match', () => {
  const packages = new Map([
    ['@test/a', 'packages/a'],
    ['@test/b', 'packages/b'],
  ]);

  const result = matchWorkspacesByPkgName('@test/a', [...packages.keys()], packages);
  assert.deepEqual(result, ['packages/a']);
});

test('matchWorkspacesByPkgName: wildcard match', () => {
  const packages = new Map([
    ['@test/a', 'packages/a'],
    ['@test/b', 'packages/b'],
    ['@web/app', 'apps/web'],
  ]);

  const result = matchWorkspacesByPkgName('@test/*', [...packages.keys()], packages);
  assert.deepEqual(result.sort(), ['packages/a', 'packages/b']);
});

test('matchWorkspacesByPkgName: brace expansion', () => {
  const packages = new Map([
    ['@test/a', 'packages/a'],
    ['@test/b', 'packages/b'],
    ['@test/c', 'packages/c'],
  ]);

  const result = matchWorkspacesByPkgName('@test/{a,c}', [...packages.keys()], packages);
  assert.deepEqual(result.sort(), ['packages/a', 'packages/c']);
});

test('matchWorkspacesByDirGlob: wildcard', () => {
  const workspaceNames = ['packages/a', 'packages/b', 'apps/web', 'apps/api'];

  const result = matchWorkspacesByDirGlob('packages/*', workspaceNames);
  assert.deepEqual(result.sort(), ['packages/a', 'packages/b']);
});

test('matchWorkspacesByDirGlob: brace expansion', () => {
  const workspaceNames = ['packages/a', 'packages/b', 'apps/web', 'apps/api'];

  const result = matchWorkspacesByDirGlob('{packages,apps}/a*', workspaceNames);
  assert.deepEqual(result.sort(), ['apps/api', 'packages/a']);
});
