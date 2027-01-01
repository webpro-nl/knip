import assert from 'node:assert/strict';
import test from 'node:test';
import { exec } from '../helpers/exec.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/treat-config-hints-as-errors');
const hintLine = 'pineapple  Remove from package.json → knip → ignoreDependencies';
const description = 'pineapple: Remove from package.json → knip → ignoreDependencies';

test('knip --reporter compact writes configuration hints', () => {
  const { stdout, stderr } = exec('knip --reporter compact', { cwd });
  assert.equal(stdout, `Configuration hints (1)\n${hintLine}`);
  assert.equal(stderr, '');
});

test('knip --reporter markdown writes configuration hints', () => {
  const { stdout, stderr } = exec('knip --reporter markdown', { cwd });
  assert.equal(stdout, `# Knip report\n\n## Configuration hints (1)\n\n- ${description}`);
  assert.equal(stderr, '');
});

test('knip --reporter json has a configurationHints entry', () => {
  const { stdout } = exec('knip --reporter json', { cwd });
  const report = JSON.parse(stdout);
  assert.deepEqual(report.configurationHints, [
    {
      type: 'ignoreDependencies',
      identifier: 'pineapple',
      message: 'Remove from package.json → knip → ignoreDependencies',
      filePath: 'package.json',
    },
  ]);
});

test('knip --reporter codeclimate has a configuration hint entry', () => {
  const { stdout } = exec('knip --reporter codeclimate', { cwd });
  const entries = JSON.parse(stdout);
  const hints = entries.filter((entry: { check_name?: string }) => entry.check_name === 'Configuration hints');
  assert.equal(hints.length, 1);
  assert.equal(hints[0].description, description);
  assert.equal(hints[0].location.path, 'package.json');
});

test('knip --reporter sarif has a configuration hint result', () => {
  const { stdout } = exec('knip --reporter sarif', { cwd });
  const report = JSON.parse(stdout);
  const run = report.runs[0];
  const { rules } = run.tool.driver;
  const { results } = run;
  assert.equal(results.length, 1);
  assert.equal(results[0].ruleId, 'knip/configuration-hints');
  assert.equal(results[0].message.text, description);
  assert.ok(rules.length > 0);
});

test('knip --no-config-hints keeps every reporter quiet', () => {
  for (const reporter of ['compact', 'markdown', 'json', 'codeclimate', 'sarif']) {
    const { stdout } = exec(`knip --reporter ${reporter} --no-config-hints`, { cwd });
    assert.ok(!stdout.includes('Configuration hints'), reporter);
    assert.ok(!stdout.includes('configurationHints'), reporter);
    assert.ok(!stdout.includes('pineapple'), reporter);
  }
});
