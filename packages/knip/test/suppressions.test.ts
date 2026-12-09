import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import test from 'node:test';
import { main } from '../src/index.ts';
import type { Rules } from '../src/types/issues.ts';
import type { Suppressions, SuppressionScope } from '../src/types/suppressions.ts';
import { defaultRules } from '../src/util/issue-initializers.ts';
import { join } from '../src/util/path.ts';
import {
  applySuppressions,
  generateSuppressions,
  mergeSuppressions,
  pruneSuppressions,
} from '../src/util/suppressions.ts';
import baseCounters from './helpers/baseCounters.ts';
import { copyFixture } from './helpers/copy-fixture.ts';
import { createOptions } from './helpers/create-options.ts';
import { exec } from './helpers/exec.ts';
import { resolve } from './helpers/resolve.ts';

const cwd = resolve('fixtures/suppressions');

const allInScope: SuppressionScope = () => true;

test('A consumer can rename its namespace alias without invalidating a suppression', async () => {
  const project = await copyFixture('fixtures/re-exports/aliased-ns');
  const file = join(project, '.knip-suppressions.json');
  assert.equal(exec('knip --suppress-all', { cwd: project }).status, 0);
  const saved = JSON.parse(await readFile(file, 'utf8'));
  assert.deepEqual(saved.suppressions['2-second.ts'].exports, { second: {} });
  saved.suppressions['2-second.ts'].exports.second.ticket = 'KNIP-1';
  await writeFile(file, JSON.stringify(saved));

  const consumer = join(project, '4-collect.ts');
  await writeFile(consumer, (await readFile(consumer, 'utf8')).replaceAll('NS', 'renamed'));

  assert.equal(exec('knip --check-suppressions', { cwd: project }).status, 0);
  const { suppressedIssues } = await main(await createOptions({ cwd: project }));
  assert.equal(suppressedIssues.exports['2-second.ts'].second.parentSymbol, 'renamed');
  assert.equal(exec('knip --suppress-all', { cwd: project }).status, 0);
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), saved);
});

test('Suppress type exports by their own names', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/exports/basic') });
  const { issues } = await main(options);
  const entries = generateSuppressions(issues, options.cwd).suppressions['my-namespace.ts'];
  assert.deepEqual(Object.keys(entries.types ?? {}), ['MyNamespace']);
});

test('Keep the declaring enum and namespace in member suppressions', async () => {
  const options = await createOptions({ cwd: resolve('fixtures/namespaces/ts-namespace-dynamic-import') });
  const { issues } = await main(options);
  const entries = generateSuppressions(issues, options.cwd).suppressions['util.ts'];
  assert.deepEqual(Object.keys(entries.enumMembers ?? {}), ['Mode.Unused']);
  assert.deepEqual(Object.keys(entries.namespaceMembers ?? {}), ['Util.unused']);
});

test('Baseline: fixture produces expected issues without suppressions', async () => {
  const options = await createOptions({ cwd, noSuppressions: true });
  const { issues, counters } = await main(options);

  assert(Object.keys(issues.files).length > 0);
  assert(issues.exports['module.ts']['unusedExport']);
  assert(issues.exports['module.ts']['anotherUnused']);
  assert(issues.dependencies['package.json']['used-pkg']);
  assert(issues.dependencies['package.json']['unused-pkg']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    dependencies: 2,
    exports: 2,
    processed: 3,
    total: 3,
  });
});

test('generateSuppressions creates correct structure', async () => {
  const options = await createOptions({ cwd, noSuppressions: true });
  const { issues } = await main(options);

  const suppressions = generateSuppressions(issues, cwd);

  assert.equal(suppressions.version, 1);
  assert(suppressions.suppressions['unused.ts']);
  const fileSymbols = suppressions.suppressions['unused.ts'].files;
  assert(fileSymbols);
  assert(fileSymbols['unused.ts']);

  assert(suppressions.suppressions['module.ts']);
  const exportSymbols = suppressions.suppressions['module.ts'].exports;
  assert(exportSymbols);
  assert(exportSymbols['anotherUnused']);
  assert(exportSymbols['unusedExport']);

  assert(suppressions.suppressions['package.json']);
  const depSymbols = suppressions.suppressions['package.json'].dependencies;
  assert(depSymbols);
  assert(depSymbols['unused-pkg']);
  assert(depSymbols['used-pkg']);
});

test('generateSuppressions with --include only includes that type', async () => {
  const options = await createOptions({ cwd, noSuppressions: true });
  const { issues } = await main(options);

  const rules: Rules = { ...defaultRules };
  for (const type of Object.keys(rules) as (keyof Rules)[]) {
    if (type !== 'exports') rules[type] = 'off';
  }
  const suppressions = generateSuppressions(issues, cwd, rules);

  assert.equal(suppressions.version, 1);
  assert(suppressions.suppressions['module.ts']);
  assert(!suppressions.suppressions['unused.ts']);
  assert(!suppressions.suppressions['package.json']);
});

test('--suppress-all with --include merges with existing', async () => {
  const options = await createOptions({ cwd, noSuppressions: true });
  const { issues } = await main(options);

  const existing: Suppressions = {
    version: 1,
    suppressions: {
      'package.json': {
        dependencies: { 'unused-pkg': {} },
      },
    },
  };

  const rules: Rules = { ...defaultRules };
  for (const type of Object.keys(rules) as (keyof Rules)[]) {
    if (type !== 'exports') rules[type] = 'off';
  }
  const newSuppressions = generateSuppressions(issues, cwd, rules);
  const merged = mergeSuppressions(existing, newSuppressions);

  assert(merged.suppressions['module.ts']?.exports);
  assert(merged.suppressions['package.json']?.dependencies);
  assert(!merged.suppressions['unused.ts']);
});

test('applySuppressions filters matching issues', async () => {
  const options = await createOptions({ cwd, noSuppressions: true });
  const { issues } = await main(options);

  const suppressions: Suppressions = {
    version: 1,
    suppressions: {
      'module.ts': {
        exports: { unusedExport: {}, anotherUnused: {} },
      },
      'package.json': {
        dependencies: { 'unused-pkg': {} },
      },
    },
  };

  const result = applySuppressions(issues, suppressions, cwd);

  assert.equal(result.suppressedCount, 3);
  assert(!issues.exports['module.ts']);
  assert(issues.dependencies['package.json']['used-pkg']);
  assert(!issues.dependencies['package.json']['unused-pkg']);
});

test('mergeSuppressions combines two suppressions objects', () => {
  const existing: Suppressions = {
    version: 1,
    suppressions: {
      'module.ts': {
        exports: { unusedExport: {} },
      },
    },
  };

  const incoming: Suppressions = {
    version: 1,
    suppressions: {
      'module.ts': {
        exports: { anotherUnused: {} },
      },
      'package.json': {
        dependencies: { 'unused-pkg': {} },
      },
    },
  };

  const merged = mergeSuppressions(existing, incoming);

  assert.equal(merged.version, 1);
  assert(merged.suppressions['module.ts']);
  const symbols = merged.suppressions['module.ts'].exports;
  assert(symbols);
  assert(symbols['anotherUnused']);
  assert(symbols['unusedExport']);
  assert(merged.suppressions['package.json']);
});

test('generateSuppressions skips warn-level issue types', async () => {
  const options = await createOptions({ cwd, noSuppressions: true });
  const { issues } = await main(options);

  const rules: Rules = { ...defaultRules, exports: 'warn' };
  const suppressions = generateSuppressions(issues, cwd, rules);

  assert(!suppressions.suppressions['module.ts']?.exports);
  assert(suppressions.suppressions['package.json']?.dependencies);
  assert(suppressions.suppressions['unused.ts']?.files);
});

test('applySuppressions skips warn-level issue types', async () => {
  const options = await createOptions({ cwd, noSuppressions: true });
  const { issues } = await main(options);

  const suppressions: Suppressions = {
    version: 1,
    suppressions: {
      'module.ts': {
        exports: { unusedExport: {}, anotherUnused: {} },
      },
      'package.json': {
        dependencies: { 'unused-pkg': {} },
      },
    },
  };

  const rules: Rules = { ...defaultRules, exports: 'warn' };
  const result = applySuppressions(issues, suppressions, cwd, rules);

  assert.equal(result.suppressedCount, 1);
  assert(issues.exports['module.ts']['unusedExport']);
  assert(issues.exports['module.ts']['anotherUnused']);
  assert(!issues.dependencies['package.json']['unused-pkg']);
});

test('mergeSuppressions preserves existing symbol metadata', () => {
  const existing: Suppressions = {
    version: 1,
    suppressions: {
      'module.ts': {
        exports: { unusedExport: {} },
      },
    },
  };

  const incoming: Suppressions = {
    version: 1,
    suppressions: {
      'module.ts': {
        exports: { unusedExport: { until: '2026-12-31' }, anotherUnused: { until: '2026-12-31' } },
      },
    },
  };

  const merged = mergeSuppressions(existing, incoming);

  const symbols = merged.suppressions['module.ts'].exports;
  assert(symbols);
  assert.equal(symbols['unusedExport'].until, undefined);
  assert.equal(symbols['anotherUnused'].until, '2026-12-31');
});

test('mergeSuppressions preserves until on new symbols', () => {
  const existing: Suppressions = {
    version: 1,
    suppressions: {
      'module.ts': {
        exports: { unusedExport: { until: '2026-12-31' } },
      },
    },
  };

  const incoming: Suppressions = {
    version: 1,
    suppressions: {
      'module.ts': {
        exports: { anotherUnused: { until: '2027-06-01' } },
      },
    },
  };

  const merged = mergeSuppressions(existing, incoming);

  const symbols = merged.suppressions['module.ts'].exports;
  assert(symbols);
  assert.equal(symbols['unusedExport'].until, '2026-12-31');
  assert.equal(symbols['anotherUnused'].until, '2027-06-01');
});

test('Regular run auto-prunes stale suppressions', async () => {
  const options = await createOptions({ cwd, noSuppressions: true });
  const { issues } = await main(options);

  const existing: Suppressions = {
    version: 1,
    suppressions: {
      'module.ts': {
        exports: { unusedExport: {}, anotherUnused: {}, alreadyFixed: {} },
      },
      'deleted-file.ts': {
        exports: { gone: {} },
      },
    },
  };

  const updated = pruneSuppressions(existing, allInScope, (key, type) => issues[type][key]);
  const isChanged = JSON.stringify(existing) !== JSON.stringify(updated);

  assert(isChanged);
  assert(updated.suppressions['module.ts']?.exports?.['unusedExport']);
  assert(updated.suppressions['module.ts']?.exports?.['anotherUnused']);
  assert(!updated.suppressions['module.ts']?.exports?.['alreadyFixed']);
  assert(!updated.suppressions['deleted-file.ts']);
});

test('Regular run detects no change when suppressions match', async () => {
  const options = await createOptions({ cwd, noSuppressions: true });
  const { issues } = await main(options);

  const existing: Suppressions = {
    version: 1,
    suppressions: {
      'module.ts': {
        exports: { unusedExport: {}, anotherUnused: {} },
      },
    },
  };

  const updated = pruneSuppressions(existing, allInScope, (key, type) => issues[type][key]);
  const isChanged = JSON.stringify(existing) !== JSON.stringify(updated);

  assert(!isChanged);
});
