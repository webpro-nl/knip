import assert from 'node:assert/strict';
import test from 'node:test';
import { exec } from '../helpers/exec.ts';
import { resolve } from '../helpers/resolve.ts';

test('knip --treat-config-hints-as-errors', () => {
  const cwd = resolve('fixtures/treat-config-hints-as-errors');
  const result = exec('knip --treat-config-hints-as-errors', { cwd });
  assert.equal(
    result.stderr,
    'Configuration hints (1)\npineapple  Remove from package.json → knip → ignoreDependencies'
  );
  assert.equal(result.status, 1);
});

test('knip (treatConfigHintsAsErrors: true)', () => {
  const cwd = resolve('fixtures/treat-config-hints-as-errors2');
  const result = exec('knip', { cwd });
  assert.equal(result.stderr, 'Configuration hints (1)\nbananas  Remove from package.json → knip → ignoreDependencies');
  assert.equal(result.status, 1);
});

test('knip (production)', () => {
  const cwd = resolve('fixtures/treat-config-hints-as-errors2');
  const result = exec('knip --production', { cwd });
  assert.equal(result.stderr, '');
  assert.equal(result.status, 0);
});

const hints = 'Configuration hints (1)\nbananas  Remove from package.json → knip → ignoreDependencies';
const hintsCwd = resolve('fixtures/treat-config-hints-as-errors2');

test('knip --reporter json (configuration hints as errors)', () => {
  const result = exec('knip --reporter json', { cwd: hintsCwd });
  assert.equal(result.stderr, hints);
  assert.deepEqual(JSON.parse(result.stdout), { issues: [], suppressed: [] });
  assert.equal(result.status, 1);
});

test('knip --reporter compact (configuration hints as errors)', () => {
  const result = exec('knip --reporter compact', { cwd: hintsCwd });
  assert.equal(result.stderr, hints);
  assert.equal(result.stdout, '');
  assert.equal(result.status, 1);
});

test('knip custom reporter (configuration hints as errors)', () => {
  const result = exec('knip --reporter ../cli-reporter/index.js', { cwd: hintsCwd });
  assert.equal(result.stdout, 'hi from js reporter');
  assert.equal(result.stderr, hints);
  assert.equal(result.status, 1);
});

test('knip --reporter symbols --reporter json (configuration hints shown once)', () => {
  const result = exec('knip --reporter symbols --reporter json', { cwd: hintsCwd });
  assert.equal(result.stderr, hints);
  assert.equal(result.status, 1);
});

test('knip --reporter github-actions --reporter json (configuration hints not repeated)', () => {
  const result = exec('knip --reporter github-actions --reporter json', { cwd: hintsCwd });
  assert.equal(result.stderr, '');
  assert.equal(result.status, 1);
});

test('knip --reporter json (configuration hints not as errors)', () => {
  const result = exec('knip --reporter json', { cwd: resolve('fixtures/treat-config-hints-as-errors') });
  assert.equal(result.stderr, '');
  assert.equal(result.status, 0);
});

test('knip --reporter json (unconfigured project hint not added)', () => {
  const cwd = resolve('fixtures/re-exports/ambiguous-barrel');
  const args = 'knip -c incomplete-entry.json --include files --max-issues 100 --treat-config-hints-as-errors';

  const symbols = exec(args, { cwd });
  assert.match(symbols.stderr, /unused files\)/);
  assert.equal(symbols.status, 1);

  const json = exec(`${args} --reporter json`, { cwd });
  assert.equal(json.stderr, '');
  assert.equal(json.status, 0);
});
