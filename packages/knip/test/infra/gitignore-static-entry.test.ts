import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { isGitIgnored } from '../../src/util/glob.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/infra/gitignore-static-entry');

test('Keep gitignored files out of static and default entry paths', async () => {
  const options = await createOptions({ cwd });
  const { counters } = await main(options);

  assert.equal(isGitIgnored(`${cwd}/dist/index.d.ts`), true);
  assert.equal(isGitIgnored(`${cwd}/main.js`), true);
  assert.equal(isGitIgnored(`${cwd}/index.ts`), false);
  assert.deepEqual(counters, {
    ...baseCounters,
    processed: 1,
    total: 1,
  });
});

for (const pattern of ['main.js', '*.js']) {
  test(`Include gitignored files in configured entry patterns (${pattern})`, async () => {
    const options = await createOptions({ cwd });
    options.parsedConfig.entry = ['index.ts', pattern];
    const { issues, counters } = await main(options);

    assert.deepEqual(Object.keys(issues.unlisted), ['main.js']);
    assert.deepEqual(counters, { ...baseCounters, unlisted: 1, processed: 2, total: 2 });
  });
}
