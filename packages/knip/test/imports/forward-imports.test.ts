import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { ProjectPrincipal } from '../../src/ProjectPrincipal.ts';
import { run } from '../../src/run.ts';
import type { MainOptions } from '../../src/util/create-options.ts';
import { join } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/ignore-exports-used-in-file/false');

const runWithEntryNode = async (t: TestContext, options: MainOptions) => {
  const analyzeSourceFile = t.mock.method(ProjectPrincipal.prototype, 'analyzeSourceFile');
  const { results, session } = await run(options);
  assert.equal(session, undefined);

  const entryPath = join(cwd, 'index.ts');
  for (const {
    arguments: [filePath],
    result: node,
  } of analyzeSourceFile.mock.calls) {
    if (filePath === entryPath) {
      assert.ok(node);
      return { results, node };
    }
  }
  assert.fail(`Entry file was not analyzed: ${entryPath}`);
};

test('Clears forward imports in a plain run after following them', async t => {
  const options = await createOptions({ cwd });
  const { results, node } = await runWithEntryNode(t, options);

  assert.deepEqual(results.counters, { ...baseCounters, exports: 2, processed: 2, total: 2 });
  assert.equal(results.issues.exports['imported.ts']?.usedFunction, undefined);
  assert.deepEqual(
    {
      internal: node.imports.internal.size,
      imports: node.imports.imports.size,
      internalImportCache: node.internalImportCache,
    },
    { internal: 0, imports: 0, internalImportCache: undefined }
  );
});

test('Keeps forward import data in watch mode with session disabled', async t => {
  const options = await createOptions({ cwd, isWatch: true, isSession: false });
  const { node } = await runWithEntryNode(t, options);
  const importedPath = join(cwd, 'imported.ts');

  assert.ok(node.imports.internal.has(importedPath));
  assert.ok(node.internalImportCache?.has(importedPath));
  const [record] = node.imports.imports;
  assert.ok(record);
  assert.equal(record.filePath, importedPath);
  assert.ok(record.line > 0);
});
