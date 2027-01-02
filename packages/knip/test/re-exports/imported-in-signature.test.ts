import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/re-exports/imported-in-signature');

test('Report unused re-export specifiers of imported project bindings used in signatures', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  assert(issues.types['service.ts']['Holiday']);
  assert(issues.types['service.ts']['Season']);

  assert.deepEqual(counters, {
    ...baseCounters,
    types: 2,
    processed: 4,
    total: 4,
  });
});

test('Keep re-export specifiers of imported bindings at entry boundaries with includeEntryExports', async () => {
  const options = await createOptions({ cwd, isIncludeEntryExports: true });
  const { issues, counters } = await main(options);

  assert(issues.types['service.ts']['Holiday']);
  assert(issues.types['service.ts']['Season']);
  assert(issues.types['index.ts']['Schedule']);
  assert(!issues.types['index.ts']?.['Ticket']);
  assert(!issues.types['service.ts']?.['Schedule']);
  assert(!issues.types['service.ts']?.['ExternalConfig']);

  assert.deepEqual(counters, {
    ...baseCounters,
    types: 3,
    processed: 4,
    total: 4,
  });
});
