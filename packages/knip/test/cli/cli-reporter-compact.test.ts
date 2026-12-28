import assert from 'node:assert/strict';
import test from 'node:test';
import compact from '../../src/reporters/compact.ts';
import { run } from '../../src/run.ts';
import { toReporterOptions } from '../../src/util/preprocessor.ts';
import { createOptions } from '../helpers/create-options.ts';
import { exec } from '../helpers/exec.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/compact-reporter');

test('knip --reporter compact (with empty issue records after ignore)', () => {
  const expected = `Unused dependencies (1)
package.json: unused-dep`;

  const { stdout, stderr } = exec('knip --reporter compact', { cwd });
  assert.equal(stderr, '');
  assert.equal(stdout, expected);
});

test('knip --reporter compact (single included issue type)', () => {
  const expected = `Unused dependencies (1)
package.json: unused-dep`;

  const { stdout, stderr } = exec('knip --reporter compact --include dependencies --strict --no-config-hints', { cwd });
  assert.equal(stderr, '');
  assert.equal(stdout, expected);
});

test('knip --reporter compact (configuration hints as errors)', () => {
  const expected = `Configuration hints (1)
bananas  Remove from package.json → knip → ignoreDependencies`;

  const { stdout, stderr, status } = exec('knip --reporter compact', {
    cwd: resolve('fixtures/treat-config-hints-as-errors2'),
  });
  assert.equal(stderr, expected);
  assert.equal(stdout, '');
  assert.equal(status, 1);
});

for (const isDisableConfigHints of [false, true]) {
  test(`compact reporter success message (configuration hints as errors, disabled: ${isDisableConfigHints})`, async () => {
    const options = await createOptions({ cwd: resolve('fixtures/treat-config-hints-as-errors2') });
    const { results } = await run(options);
    let output = '';
    compact({
      ...toReporterOptions(options, results),
      isDisableConfigHints,
      isShowProgress: true,
      write: text => {
        output += text;
      },
    });
    assert.equal(output, isDisableConfigHints ? '✂️  Excellent, Knip found no issues.' : '');
  });
}
