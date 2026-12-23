import assert from 'node:assert/strict';
import { readFile, rm } from 'node:fs/promises';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { join } from '../../src/util/path.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';
import { createOptions } from '../helpers/create-options.ts';

test('Keep dependencies needed by type-only imports when fixing in strict mode', async t => {
  const cwd = await copyFixture('fixtures/dependencies/strict-type-fix');
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const { issues, counters } = await main(await createOptions({ cwd, isStrict: true, isFix: true }));

  const manifest = JSON.parse(await readFile(join(cwd, 'package.json'), 'utf8'));
  assert.deepEqual(manifest.dependencies, { '@types/picomatch': '*', yaml: '*' });
  assert(issues.dependencies['package.json'].unused.isFixed);
  assert.equal(counters.dependencies, 2);

  const rerun = await main(await createOptions({ cwd, isStrict: true }));
  assert.equal(rerun.counters.unlisted, 0);
  assert.equal(rerun.counters.dependencies, 2);
});
