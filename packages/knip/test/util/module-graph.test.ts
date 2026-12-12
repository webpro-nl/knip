import assert from 'node:assert/strict';
import test from 'node:test';
import { deserialize, serialize } from 'node:v8';
import { isReferenced } from '../../src/graph-explorer/operations/is-referenced.ts';
import type { ImportMaps, ModuleGraph } from '../../src/types/module-graph.ts';
import { addValue, createFileNode, createImports, updateImportMap } from '../../src/util/module-graph.ts';

test('Reverse index does not share identifier sets with the importing nodes', () => {
  const graph: ModuleGraph = new Map();
  const createImporter = (filePath: string) => {
    const node = createFileNode();
    const importMaps = createImports();
    addValue((importMaps.import ??= new Map()), 'apple', filePath);
    node.imports.internal.set('/orchard/fruits.ts', importMaps);
    return node;
  };

  const first = createImporter('/orchard/first.ts');
  const second = createImporter('/orchard/second.ts');
  updateImportMap(first, first.imports.internal, graph);
  updateImportMap(second, second.imports.internal, graph);

  assert.deepEqual(
    [...(graph.get('/orchard/fruits.ts')?.importedBy?.import?.get('apple') ?? [])],
    ['/orchard/first.ts', '/orchard/second.ts']
  );
  assert.deepEqual(
    [...(first.imports.internal.get('/orchard/fruits.ts')?.import?.get('apple') ?? [])],
    ['/orchard/first.ts']
  );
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
