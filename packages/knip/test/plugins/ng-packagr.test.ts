import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/ng-packagr');

test('Map package.json entries to the source of ng-packagr assets', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters, configurationHints } = await main(options);

  assert.deepEqual(Object.keys(issues.files).sort(), ['src/styles/_reset.scss', 'src/styles/_unused.scss']);

  assert.deepEqual(
    configurationHints.map(hint => hint.identifier),
    ['./_reset.scss', './legacy.css', './themes/']
  );

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    processed: 8,
    total: 8,
  });
});
