import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getOverrideCatalogReferences } from '../../src/util/catalog.ts';

test('Should resolve package name from single-level and multi-level override selectors', () => {
  const references = getOverrideCatalogReferences({
    'foo>bar': 'catalog:',
    'foo>bar>baz': 'catalog:',
    'foo@1.0.0>bar@2.0.0>@scope/baz@3.0.0:peer': 'catalog:named',
    'foo@>=1.0.0>bar@>=2.0.0>qux': 'catalog:',
    'foo@>1.0.0': 'catalog:',
    'foo@>=1.0.0': 'catalog:',
  });

  assert.deepEqual(references, [
    { catalogName: 'default', packageName: 'bar', selector: 'foo>bar' },
    { catalogName: 'default', packageName: 'baz', selector: 'foo>bar>baz' },
    { catalogName: 'named', packageName: '@scope/baz', selector: 'foo@1.0.0>bar@2.0.0>@scope/baz@3.0.0:peer' },
    { catalogName: 'default', packageName: 'qux', selector: 'foo@>=1.0.0>bar@>=2.0.0>qux' },
    { catalogName: 'default', packageName: 'foo', selector: 'foo@>1.0.0' },
    { catalogName: 'default', packageName: 'foo', selector: 'foo@>=1.0.0' },
  ]);
});
