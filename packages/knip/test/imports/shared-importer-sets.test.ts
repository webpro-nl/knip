import assert from 'node:assert/strict';
import test from 'node:test';
import { run } from '../../src/run.ts';
import { join } from '../../src/util/path.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

test('Shares parsed importer sets and indexes all importers', async () => {
  const cwd = resolve('fixtures/imports/shared-importer-sets');
  const { session } = await run(await createOptions({ cwd, isSession: true }));
  assert.ok(session);
  const graph = session.getGraph();

  const first = join(cwd, 'first.ts');
  const second = join(cwd, 'second.ts');
  const third = join(cwd, 'third.ts');
  const fruits = join(cwd, 'fruits.ts');
  const citrus = join(cwd, 'citrus.ts');

  const firstImports = graph.get(first)?.imports.internal;
  const fruitImports = firstImports?.get(fruits);
  const apple = fruitImports?.import?.get('apple');
  const stoneFruit = fruitImports?.importAs?.get('plum')?.get('stoneFruit');
  const lemon = firstImports?.get(citrus)?.import?.get('lemon');
  assert.deepEqual(apple, new Set([first]));
  assert.equal(apple, lemon, 'direct imports from different targets share the importer set');
  assert.equal(apple, stoneFruit, 'the direct import and alias share the importer set');

  const fruitImporters = graph.get(fruits)?.importedBy;
  const expectedImporters = new Set([first, second, third]);
  assert.deepEqual(fruitImporters?.import?.get('apple'), expectedImporters, 'the direct import lists all three paths');
  assert.deepEqual(
    fruitImporters?.importAs?.get('plum')?.get('stoneFruit'),
    expectedImporters,
    'the alias lists all three paths'
  );
  assert.deepEqual(graph.get(citrus)?.importedBy?.import?.get('lemon'), new Set([first]));
});
