import assert from 'node:assert/strict';
import { appendFile, rm } from 'node:fs/promises';
import test from 'node:test';
import { createSession } from '../../src/session/session.ts';
import { join } from '../../src/util/path.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';
import { createOptions } from '../helpers/create-options.ts';

test('a session marks exports that a suppressed re-export names as not fixable', async t => {
  const cwd = await copyFixture('fixtures/fix-suppressions', 'knip-session-suppressions-');
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const session = await createSession(await createOptions({ cwd, isSession: true }));
  const getTypes = () => session.getIssues().issues.types['module.ts'];

  assert.equal(getTypes().Circle.isFixable, false);
  assert.equal(getTypes().Unused.isFixable, undefined);

  await appendFile(join(cwd, 'module.ts'), 'export type Added = string;\n');
  await session.handleFileChanges([{ type: 'modified', filePath: 'module.ts' }]);

  assert.equal(getTypes().Circle.isFixable, false);
  assert.equal(getTypes().Added.isFixable, undefined);
});
