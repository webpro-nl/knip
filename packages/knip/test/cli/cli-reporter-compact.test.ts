import assert from 'node:assert/strict';
import test from 'node:test';
import compact from '../../src/reporters/compact.ts';
import { run } from '../../src/run.ts';
import type { ReporterOptions } from '../../src/types/issues.ts';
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

const getTerminalOutput = async (fixture: string, overrides?: Partial<ReporterOptions>) => {
  const options = await createOptions({ cwd: resolve(fixture) });
  const { results } = await run(options);
  let output = '';
  const write = (text: string) => {
    output += text;
  };
  compact({ ...toReporterOptions(options, results), isShowProgress: true, ...overrides, write });
  return output;
};

const success = '✂️  Excellent, Knip found no issues.';

test('compact reporter has no success message with configuration hints as errors', async () => {
  const fixture = 'fixtures/treat-config-hints-as-errors2';
  assert.equal(await getTerminalOutput(fixture), '');
  assert.equal(await getTerminalOutput(fixture, { isDisableConfigHints: true }), success);
  assert.equal(await getTerminalOutput(fixture, { isTreatConfigHintsAsErrors: false }), success);
  assert.equal(await getTerminalOutput(fixture, { configurationHints: [] }), success);
});

test('compact reporter has no success message with tag hints as errors', async () => {
  const fixture = 'fixtures/treat-tag-hints-as-errors2';
  assert.equal(await getTerminalOutput(fixture), '');
  assert.equal(await getTerminalOutput(fixture, { isDisableTagHints: true }), success);
  assert.equal(await getTerminalOutput(fixture, { isTreatTagHintsAsErrors: false }), success);
  assert.equal(await getTerminalOutput(fixture, { tagHints: new Set() }), success);
});
