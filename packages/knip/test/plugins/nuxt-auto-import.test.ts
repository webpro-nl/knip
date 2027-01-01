import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/nuxt-auto-import');

test('Find dependencies and entries through generated definitions in .nuxt dir', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert('composables/useTheme.ts' in issues.files);
  assert(!('components/StatusBadge.vue' in issues.files));

  assert(issues.dependencies['package.json']['vue']);
  assert(issues.dependencies['package.json']['@vueuse/nuxt']);

  assert(issues.exports['utils/format.ts']['formatNumber']);
  assert(issues.exports['server/utils/releases.ts']['releaseZipName']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 1,
    dependencies: 2,
    exports: 2,
    processed: 10,
    total: 10,
  });
});
