import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/vitest19');

test('Find dependencies with the Vitest plugin when string projects match directories and plain files', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters, hasConfigLoadErrors } = await main(options);

  assert(!hasConfigLoadErrors);
  assert(!issues.files['packages/core/setup.ts']);
  assert(!issues.files['packages/ui/setup.ts']);
  assert(!issues.files['packages/ui/ratio-setup.ts']);
  assert(!issues.files['packages/ui/checks/layout.firefox.ts']);
  assert(!issues.files['packages/ui/setup-browser.ts']);
  assert(!issues.files['packages/ui/setup-firefox.ts']);
  assert(issues.files['packages/legacy/vitest.config.ts']);
  assert(issues.files['packages/legacy/setup.ts']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    processed: 14,
    total: 14,
  });
});

test('Keep browser entries out of production', async () => {
  const { issues } = await main(await createOptions({ cwd, isProduction: true }));
  assert('packages/ui/ratio-setup.ts' in issues.files);
  assert('packages/ui/checks/layout.firefox.ts' in issues.files);
  assert('packages/ui/setup-browser.ts' in issues.files);
  assert('packages/ui/setup-firefox.ts' in issues.files);
});
