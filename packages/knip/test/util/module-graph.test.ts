import assert from 'node:assert/strict';
import test from 'node:test';
import type { ModuleGraph } from '../../src/types/module-graph.ts';
import { addNsValue, addValue, createFileNode, createImports, updateImportMap } from '../../src/util/module-graph.ts';

test('Reverse index copies a shared importer set when another file joins', () => {
  const graph: ModuleGraph = new Map();
  const source = '/orchard/fruits.ts';
  const firstPath = '/orchard/first.ts';
  const secondPath = '/orchard/second.ts';
  const firstPaths = new Set([firstPath]);
  const secondPaths = new Set([secondPath]);

  const first = createFileNode();
  const firstImports = createImports();
  addValue(firstImports.import, 'apple', firstPaths);
  addValue(firstImports.import, 'pear', firstPaths);
  addNsValue(firstImports.importAs, 'plum', 'stoneFruit', firstPaths);
  first.imports.internal.set(source, firstImports);
  updateImportMap(first, first.imports.internal, graph);

  const reverse = graph.get(source)?.importedBy;
  assert.ok(reverse);
  assert.equal(reverse.import.get('apple'), firstPaths);
  assert.equal(reverse.import.get('pear'), firstPaths);
  assert.equal(reverse.importAs.get('plum')?.get('stoneFruit'), firstPaths);

  const second = createFileNode();
  const secondImports = createImports();
  addValue(secondImports.import, 'apple', secondPaths);
  addNsValue(secondImports.importAs, 'plum', 'stoneFruit', secondPaths);
  second.imports.internal.set(source, secondImports);
  updateImportMap(second, second.imports.internal, graph);

  assert.deepEqual(reverse.import.get('apple'), new Set([firstPath, secondPath]));
  assert.deepEqual(reverse.importAs.get('plum')?.get('stoneFruit'), new Set([firstPath, secondPath]));
  assert.deepEqual(reverse.import.get('pear'), new Set([firstPath]));
  assert.deepEqual(firstImports.import.get('apple'), new Set([firstPath]));
  assert.deepEqual(firstImports.importAs.get('plum')?.get('stoneFruit'), new Set([firstPath]));
  assert.deepEqual(secondImports.import.get('apple'), new Set([secondPath]));
});
