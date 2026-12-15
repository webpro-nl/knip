import assert from 'node:assert/strict';
import test from 'node:test';
import { deserialize, serialize } from 'node:v8';
import { isReferenced } from '../../src/graph-explorer/operations/is-referenced.ts';
import type { ImportMaps, ModuleGraph } from '../../src/types/module-graph.ts';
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
  addValue((firstImports.import ??= new Map()), 'apple', firstPaths);
  addValue((firstImports.import ??= new Map()), 'pear', firstPaths);
  addNsValue((firstImports.importAs ??= new Map()), 'plum', 'stoneFruit', firstPaths);
  first.imports.internal.set(source, firstImports);
  updateImportMap(first, first.imports.internal, graph);

  const reverse = graph.get(source)?.importedBy;
  assert.ok(reverse);
  assert.equal(reverse.import?.get('apple'), firstPaths);
  assert.equal(reverse.import?.get('pear'), firstPaths);
  assert.equal(reverse.importAs?.get('plum')?.get('stoneFruit'), firstPaths);

  const second = createFileNode();
  const secondImports = createImports();
  addValue((secondImports.import ??= new Map()), 'apple', secondPaths);
  addNsValue((secondImports.importAs ??= new Map()), 'plum', 'stoneFruit', secondPaths);
  second.imports.internal.set(source, secondImports);
  updateImportMap(second, second.imports.internal, graph);

  assert.deepEqual(reverse.import?.get('apple'), new Set([firstPath, secondPath]));
  assert.deepEqual(reverse.importAs?.get('plum')?.get('stoneFruit'), new Set([firstPath, secondPath]));
  assert.deepEqual(reverse.import?.get('pear'), new Set([firstPath]));
  assert.deepEqual(firstImports.import?.get('apple'), new Set([firstPath]));
  assert.deepEqual(firstImports.importAs?.get('plum')?.get('stoneFruit'), new Set([firstPath]));
  assert.deepEqual(secondImports.import?.get('apple'), new Set([secondPath]));
});

test('Missing collections and serialized empty collections both act as empty imports', () => {
  const cachedImports: ImportMaps = deserialize(
    serialize({
      refs: new Set(),
      import: new Map(),
      importAs: new Map(),
      importNs: new Map(),
      reExport: new Map(),
      reExportAs: new Map(),
      reExportNs: new Map(),
    })
  );
  const graph: ModuleGraph = new Map();
  const importer = createFileNode();
  const source = '/orchard/fruits.ts';

  const emptyImports = createImports();
  assert.ok(Object.values(emptyImports).every(collection => collection === undefined));

  for (const imports of [emptyImports, cachedImports]) {
    importer.imports.internal.set(source, imports);
    updateImportMap(importer, importer.imports.internal, graph);
    assert.deepEqual(graph.get(source)?.importedBy, createImports());
    assert.deepEqual(isReferenced(graph, new Set(), source, 'apple', { traverseEntries: false }), [
      false,
      undefined,
      undefined,
    ]);
  }
});
