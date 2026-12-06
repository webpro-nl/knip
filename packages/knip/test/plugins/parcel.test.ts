import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/parcel');

test('Find dependencies with the Parcel plugin', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.devDependencies['package.json']['parcel']);
  assert(issues.unlisted['.parcelrc']['@parcel/config-default']);
  assert(issues.unlisted['.parcelrc']['@parcel/transformer-js']);
  assert(issues.unlisted['.parcelrc']['@parcel/transformer-react-refresh-wrap']);
  assert(issues.unlisted['.parcelrc']['@parcel/transformer-svg-react']);
  assert(issues.unlisted['.parcelrc']['@parcel/optimizer-terser']);
  assert(issues.unlisted['.parcelrc']['@parcel/optimizer-cssnano']);
  assert(issues.unlisted['.parcelrc']['@parcel/reporter-cli']);
  assert(issues.unlisted['.parcelrc']['@parcel/reporter-bundle-analyzer']);

  // Known false positive: Parcel follows the link to `src/linked.html` and bundles its script.
  assert.deepEqual(Object.keys(issues.files).sort(), ['src/linked.js', 'src/unused.js']);

  assert.deepEqual(counters, {
    ...baseCounters,
    files: 2,
    devDependencies: 1,
    binaries: 1,
    unlisted: 8,
    processed: 10,
    total: 10,
  });
});

test('Find production entries from Parcel pages', async () => {
  const { issues } = await main(await createOptions({ cwd, isProduction: true }));
  assert.deepEqual(Object.keys(issues.files).sort(), ['src/linked.js', 'src/unused.js']);
});
