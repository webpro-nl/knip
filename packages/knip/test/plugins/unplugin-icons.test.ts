import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/unplugin-icons');

test('Handle virtual icons and iconify sets with the unplugin-icons plugin', async () => {
  const options = await createOptions({ cwd });
  const { counters, configurationHints } = await main(options);

  // `~icons/mdi/home` is a virtual import (counters verify 0 unresolved), and the icon set used only through that
  // virtual path counts as referenced, so the `ignoreDependencies` entry for icon sets is redundant.
  assert.deepEqual(
    configurationHints.filter(hint => hint.type === 'ignoreDependencies'),
    [{ type: 'ignoreDependencies', workspaceName: '.', identifier: new RegExp('@iconify-json/.+') }]
  );

  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 1,
    processed: 1,
    total: 1,
  });
});
