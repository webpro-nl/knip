import assert from 'node:assert/strict';
import test from 'node:test';
import { exec } from '../helpers/exec.ts';
import { resolve } from '../helpers/resolve.ts';

test('knip --treat-tag-hints-as-errors', () => {
  const cwd = resolve('fixtures/treat-tag-hints-as-errors');
  const result = exec('knip --treat-tag-hints-as-errors', { cwd });
  assert.equal(result.stderr, 'Tag hints (1)\nUnused tag in module.ts: greeting → @internal');
  assert.equal(result.status, 1);
});

test('knip (treatTagHintsAsErrors: true)', () => {
  const cwd = resolve('fixtures/treat-tag-hints-as-errors2');
  const result = exec('knip', { cwd });
  assert.equal(result.stderr, 'Tag hints (1)\nUnused tag in module.ts: greeting → @internal');
  assert.equal(result.status, 1);
});

test('knip (--no-tag-hints overrides)', () => {
  const cwd = resolve('fixtures/treat-tag-hints-as-errors2');
  const result = exec('knip --no-tag-hints', { cwd });
  assert.equal(result.stderr, '');
  assert.equal(result.status, 0);
});

const hints = 'Tag hints (1)\nUnused tag in module.ts: greeting → @internal';
const hintsCwd = resolve('fixtures/treat-tag-hints-as-errors2');

test('knip --reporter json (tag hints as errors)', () => {
  const result = exec('knip --reporter json', { cwd: hintsCwd });
  assert.equal(result.stderr, hints);
  assert.deepEqual(JSON.parse(result.stdout), { issues: [], suppressed: [] });
  assert.equal(result.status, 1);
});

test('knip --reporter github-actions --reporter json (tag hints not repeated)', () => {
  const result = exec('knip --reporter github-actions --reporter json', { cwd: hintsCwd });
  assert.equal(result.stderr, '');
  assert.equal(result.status, 1);
});

test('knip --reporter json --no-tag-hints', () => {
  const result = exec('knip --reporter json --no-tag-hints', { cwd: hintsCwd });
  assert.equal(result.stderr, '');
  assert.equal(result.status, 0);
});

test('knip --reporter json (tag hints not as errors)', () => {
  const result = exec('knip --reporter json', { cwd: resolve('fixtures/treat-tag-hints-as-errors') });
  assert.equal(result.stderr, '');
  assert.equal(result.status, 0);
});

test('knip --reporter json --treat-tag-hints-as-errors (without tag hints)', () => {
  const cwd = resolve('fixtures/treat-config-hints-as-errors');
  const result = exec('knip --reporter json --treat-tag-hints-as-errors', { cwd });
  assert.equal(result.stderr, '');
  assert.equal(result.status, 0);
});
