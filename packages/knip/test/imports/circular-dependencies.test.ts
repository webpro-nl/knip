import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { finalizeConfigurationHints } from '../../src/reporters/util/configuration-hints.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/imports/circular-dependencies');

test('Does not report circular dependencies by default', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert.equal(Object.keys(issues.cycles).length, 0);
  assert.deepEqual(counters, { ...baseCounters, exports: 1, processed: 20, total: 20 });
});

test('Does not report exports referenced only by each other (production)', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.exports), ['stem.ts']);
  assert.deepEqual(Object.keys(issues.exports['stem.ts']), ['stem']);
  assert.deepEqual(counters, { ...baseCounters, exports: 1, processed: 19, total: 19 });
});

test('Reports circular dependencies when included', async () => {
  const options = await createOptions({ cwd, includedIssueTypes: ['cycles'] });
  const { issues, counters } = await main(options);

  const chain = 'ping.ts → pong.ts';
  const issue = issues.cycles['ping.ts'][chain];
  assert.equal(issue.symbol, chain);
  assert.deepEqual(
    issue.symbols?.map(s => s.symbol),
    ['ping.ts', 'pong.ts']
  );
  assert.deepEqual(
    issue.symbols?.map(({ kind, specifier, line, col }) => ({ kind, specifier, line, col })),
    [
      { kind: 'import', specifier: './pong', line: 1, col: 10 },
      { kind: 'import', specifier: './ping', line: 1, col: 10 },
    ]
  );
  assert.equal(issue.severity, 'warn');

  const fruitChain = 'apricot.ts → banana.ts';
  const fruitIssue = issues.cycles['apricot.ts'][fruitChain];
  assert.equal(fruitIssue.symbol, fruitChain);
  assert.deepEqual(
    fruitIssue.symbols?.map(s => s.symbol),
    ['apricot.ts', 'banana.ts']
  );

  assert.deepEqual(Object.keys(issues.cycles['citrus.ts']).sort(), [
    'citrus.ts → lemon.ts → lime.ts',
    'citrus.ts → lemon.ts → orange.ts',
  ]);

  assert.deepEqual(Object.keys(issues.cycles['yin.ts']), ['yin.ts → yang.ts']);
  assert.equal(issues.cycles['format.ts'], undefined);
  assert.equal(issues.cycles['model.ts'], undefined);

  const dynamicIssue = Object.values(issues.cycles)
    .flatMap(issuesByFile => Object.values(issuesByFile))
    .find(issue => issue.symbol.includes('zucchini.ts') && issue.symbol.includes('zoodle.ts'));
  assert.equal(dynamicIssue, undefined);
  assert.equal(issues.cycles['squash.ts'], undefined);

  assert.deepEqual(counters, { ...baseCounters, cycles: 5, processed: 20, total: 20 });
});

test('Allows circular dependencies by exact cycle path', async () => {
  const options = await createOptions({ cwd, args: { cycles: true, config: 'allow-cycle-path.json' } });
  const { issues, counters } = await main(options);

  assert.equal(issues.cycles['apricot.ts'], undefined);
  assert.equal(issues.cycles['ping.ts']['ping.ts → pong.ts'].symbol, 'ping.ts → pong.ts');
  assert.deepEqual(counters, { ...baseCounters, cycles: 4, processed: 20, total: 20 });
});

test('Allows circular dependencies in any rotation and hints unused entries', async () => {
  const options = await createOptions({
    cwd,
    args: { cycles: true, config: 'allow-cycle-rotated-and-unused.json' },
  });
  const { issues, counters, configurationHints } = await main(options);

  assert.equal(issues.cycles['apricot.ts'], undefined);
  assert.deepEqual(Object.keys(issues.cycles['citrus.ts']), ['citrus.ts → lemon.ts → orange.ts']);
  assert.equal(issues.cycles['ping.ts']['ping.ts → pong.ts'].symbol, 'ping.ts → pong.ts');
  assert.deepEqual(counters, { ...baseCounters, cycles: 3, processed: 20, total: 20 });
  assert.deepEqual(configurationHints, [
    { type: 'cycles.allow', identifier: 'citrus.ts → orange.ts → lemon.ts' },
    { type: 'cycles.allow', identifier: 'missing-a.ts → missing-b.ts' },
  ]);

  const hints = finalizeConfigurationHints(
    { issues, counters, configurationHints: [...configurationHints], includedWorkspaceDirs: [] },
    { cwd, configFilePath: 'allow-cycle-rotated-and-unused.json' }
  );
  assert.equal(hints.length, 2);
  assert.match(hints[0].message, /Remove from .*cycles\.allow/);
});

test('Includes dynamic import() cycles when cycles.dynamicImports is enabled', async () => {
  const options = await createOptions({ cwd, args: { cycles: true, config: 'dynamic-imports.json' } });
  const { issues, counters } = await main(options);

  const dynamicIssue = Object.values(issues.cycles)
    .flatMap(issuesByFile => Object.values(issuesByFile))
    .find(issue => issue.symbol.includes('zucchini.ts') && issue.symbol.includes('zoodle.ts'));

  assert.ok(dynamicIssue);
  assert.ok(dynamicIssue.symbols?.some(s => s.kind === 'dynamicImport'));
  assert.deepEqual(Object.keys(issues.cycles['squash.ts']), ['squash.ts → noodle.ts']);
  assert.deepEqual(counters, { ...baseCounters, cycles: 7, processed: 20, total: 20 });
});

test('Reports only circular dependencies with --cycles shorthand', async () => {
  const options = await createOptions({ cwd, args: { cycles: true } });
  const enabledIssueTypes = Object.entries(options.includedIssueTypes)
    .filter(([, isIncluded]) => isIncluded)
    .map(([issueType]) => issueType);

  assert.deepEqual(enabledIssueTypes, ['cycles']);
  assert.equal(options.isReportCycles, true);
  assert.equal(options.isReportFiles, false);
  assert.equal(options.isReportDependencies, false);
  assert.equal(options.isReportExports, false);
});
