import assert from 'node:assert/strict';
import test from 'node:test';
import { splitTags } from '../../src/util/tag.ts';

test('Keep exclusions and complete tag names in a comma-separated list', () => {
  assert.deepEqual(splitTags(['-internal, -lint_ignore, -v2']), [[], ['@internal', '@lint_ignore', '@v2']]);
});
