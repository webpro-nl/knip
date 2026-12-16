import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/infra/gitignore-nested-negation');

// Root .gitignore ignores a dot-prefixed directory. A nested `!*` inside that
// tree must not un-ignore sibling files (or files the nested rule would match).
test('A nested gitignore negation inside a gitignored dot-directory does not leak files', async () => {
  const options = await createOptions({ cwd });
  const { issues } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['src/orphan.ts']);
});

test('A literal plugin entry includes the named file while entry and config globs respect gitignore', async () => {
  const options = await createOptions({ cwd });
  options.parsedConfig.rolldown = {
    config: ['.build/.bun/*.ts'],
    entry: ['.build/.bun/stubs/keep.ts!', '.build/.bun/**/*.ts'],
  };
  const { issues, counters } = await main(options);

  assert.deepEqual(Object.keys(issues.files), ['src/orphan.ts']);
  assert.deepEqual(counters, { ...baseCounters, files: 1, processed: 3, total: 3 });
});

test('A literal development entry that is gitignored stays out in production mode', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  options.parsedConfig.rolldown = { entry: ['.build/.bun/stubs/keep.ts'] };
  const { counters } = await main(options);

  assert.deepEqual(counters, { ...baseCounters, processed: 0, total: 0 });
});
