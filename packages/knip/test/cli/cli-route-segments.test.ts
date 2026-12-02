import assert from 'node:assert/strict';
import test from 'node:test';
import { exec } from '../helpers/exec.ts';
import { resolve } from '../helpers/resolve.ts';

test('Find entries in route groups and dynamic route directories', () => {
  const cwd = resolve('fixtures/entry/route-segments');
  const { stdout, stderr, status } = exec('knip --treat-config-hints-as-errors', { cwd });
  assert.equal(stdout, '');
  assert.equal(stderr, '');
  assert.equal(status, 0);
});
