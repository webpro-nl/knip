import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { resolveImportGlobs } from '../../src/typescript/glob-imports.ts';
import { resetGlobs } from '../../src/util/glob.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/imports/import-meta-glob');

test('Resolve import.meta.glob patterns as entry files', async () => {
  const options = await createOptions({ cwd });
  const { counters, issues } = await main(options);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    exports: 2,
    processed: 11,
    total: 11,
  });
  assert(!issues.files['raw/orphan.ts']);
  assert(issues.exports['raw/orphan.ts'].orphan);
  assert(issues.exports['raw/used.ts'].unusedExport);
});

test('import globs exclude Git-ignored directories during discovery', () => {
  const cwd = resolve('fixtures/infra/gitignore-mixed-patterns');
  resetGlobs(cwd, true);
  const result = resolveImportGlobs([{ patterns: ['**/*.ts'] }], `${cwd}/index.ts`, pattern => [pattern], cwd);
  assert.deepEqual(result, [`${cwd}/src/entry.ts`]);
});
