import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/supabase');

test('Find dependencies with the Supabase plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(!('supabase/functions/hello-world/index.ts' in issues.files));
  assert(!('supabase/functions/mcp-server/entry.ts' in issues.files));
  assert(!('supabase/functions/mcp-tools/nested/entry.ts' in issues.files));
  assert('supabase/functions/_shared/index.ts' in issues.files);
  assert('src/unrelated.ts' in issues.files);
  assert('supabase' in issues.devDependencies['package.json']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    devDependencies: 1,
    processed: 5,
    total: 5,
  });
});
