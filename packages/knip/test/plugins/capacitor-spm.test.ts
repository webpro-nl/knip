import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugins/capacitor-spm');

test('Find dependencies with the Capacitor plugin (Swift Package Manager)', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.unlisted['capacitor.config.ts']['@capacitor/ios']);
  assert.deepEqual(Object.keys(issues.dependencies['package.json']).sort(), [
    '@capacitor/browser',
    'cordova-plugin-splashscreen',
    'lodash',
  ]);

  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 3,
    unlisted: 1,
    processed: 1,
    total: 1,
  });
});

test('Find dependencies with the Capacitor plugin (Swift Package Manager) (production)', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { issues, counters } = await main(options);

  assert(issues.unlisted['capacitor.config.ts']['@capacitor/ios']);
  assert.deepEqual(Object.keys(issues.dependencies['package.json']).sort(), [
    '@capacitor/browser',
    'cordova-plugin-splashscreen',
    'lodash',
  ]);

  assert.deepEqual(counters, {
    ...baseCounters,
    dependencies: 3,
    unlisted: 1,
    processed: 0,
    total: 0,
  });
});
