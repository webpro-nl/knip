import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/types/type-visibility');

test('Keep types referenced in exported value signatures alive (declaration emit / TS4023)', async () => {
  const options = await createOptions({ cwd });
  const { issues, counters } = await main(options);

  // Type → exported value signature: required for .d.ts emit
  assert(!issues.types['src/lib.ts']?.['ParamConfig']);
  assert(!issues.types['src/lib.ts']?.['ResponseData']);
  assert(!issues.types['src/lib.ts']?.['LogLevel']);
  assert(!issues.exports['src/lib.ts']?.['Connection']);
  assert(!issues.exports['src/lib.ts']?.['defaultHandler']);

  // Used only in function body (not signature): still flagged
  assert(issues.types['src/lib.ts']['InternalState']);

  // Type → type (structurally inlined): flagged
  assert(issues.types['src/lib.ts']['SuccessResult']);
  assert(issues.types['src/lib.ts']['ErrorResult']);
  assert(issues.types['src/lib.ts']['BaseEntity']);
  assert(issues.types['src/lib.ts']['Metadata']);

  // Directly imported: kept
  assert(!issues.types['src/lib.ts']?.['DirectlyUsed']);

  // Chain: FilterRule → FilterSet (type) → applyFilters (function).
  // FilterSet is in a value signature → kept; FilterRule structurally inlined into FilterSet → flagged.
  assert(!issues.types['src/lib.ts']?.['FilterSet']);
  assert(issues.types['src/lib.ts']['FilterRule']);

  // SharedConfig used in both function param and unused type alias → kept (via function path)
  assert(!issues.types['src/lib.ts']?.['SharedConfig']);
  assert(issues.types['src/lib.ts']['AppConfig']);

  // Genuinely unused
  assert(issues.types['src/lib.ts']['CompletelyUnused']);

  // A non-exported function cannot expose its parameter type
  assert(issues.types['src/lib.ts']['PrivateParam']);

  // A non-exported function's annotated return still determines the exported return
  assert(!issues.types['src/lib.ts']?.['AnnotatedHelperResult']);

  // Each of these files has one reference to an export, in a different place
  assert(!issues.exports['src/typeof-param.ts']?.['defaultFormatter']);
  assert(issues.exports['src/typeof-param.ts']['unusedFormatter']);
  assert(!issues.types['src/helper-return.ts']?.['DownloadFile']);
  assert(issues.types['src/helper-return.ts']['UnusedDownloadOptions']);
  assert(!issues.types['src/member-call.ts']?.['UploadFile']);
  assert(issues.types['src/member-call.ts']['UnusedUploadOptions']);
  assert(!issues.types['src/member-result.ts']?.['Receipt']);
  assert(issues.types['src/member-result.ts']['UnusedReceiptOptions']);
  assert(!issues.types['src/this-type.ts']?.['TreeNode']);
  assert(issues.types['src/this-type.ts']['UnusedTreeOptions']);

  assert.deepEqual(counters, {
    ...baseCounters,
    exports: 1,
    types: 13,
    processed: 7,
    total: 7,
  });
});
