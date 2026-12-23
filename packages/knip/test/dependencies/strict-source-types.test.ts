import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { join } from '../../src/util/path.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/dependencies/strict-source-types');

for (const isStrict of [true, false]) {
  const mode = isStrict ? 'strict' : 'production';
  test(`Check type-only imports in ${mode} mode before and after caching the other mode`, async t => {
    const options = isStrict ? { cwd, isStrict: true } : { cwd, isProduction: true };
    const uncached = await main(await createOptions(options));

    const cacheLocation = await mkdtemp(join(tmpdir(), 'knip-cache-'));
    t.after(() => rm(cacheLocation, { recursive: true, force: true }));
    const args = { cache: true, 'cache-location': cacheLocation };
    await main(await createOptions({ cwd, isProduction: true, isStrict: !isStrict, args }));
    const cached = await main(await createOptions({ ...options, args }));

    for (const { issues, counters } of [uncached, cached]) {
      assert(issues.unlisted['index.ts']?.yaml);
      assert(issues.unlisted['index.ts']?.['missing-package']);
      assert(issues.unresolved['index.ts']?.['./missing.js']);
      if (isStrict) assert(issues.dependencies['package.json']['oxc-resolver']);
      assert.deepEqual(counters, {
        ...baseCounters,
        dependencies: isStrict ? 1 : 0,
        unlisted: 2,
        unresolved: 1,
        processed: 1,
        total: 1,
      });
    }
  });
}
