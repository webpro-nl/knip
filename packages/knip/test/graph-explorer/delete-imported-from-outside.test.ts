import assert from 'node:assert/strict';
import test from 'node:test';
import { deleteImportedFromOutside } from '../../src/graph-explorer/utils.ts';
import type { ImportMaps, ModuleGraph } from '../../src/types/module-graph.ts';
import { baseFileNode, baseImportMaps } from '../helpers/baseNodeObjects.ts';
import { resolve } from '../helpers/resolve.ts';

const outside = resolve('outside.ts');

const createGraph = (importedBy: Record<string, Partial<ImportMaps>>): ModuleGraph => {
  const graph: ModuleGraph = new Map([[outside, { ...baseFileNode }]]);
  for (const name in importedBy) {
    graph.set(resolve(name), { ...baseFileNode, importedBy: { ...baseImportMaps, ...importedBy[name] } });
  }
  return graph;
};

const createFiles = (graph: ModuleGraph) => {
  const files = new Set(graph.keys());
  files.delete(outside);
  return files;
};

test('Delete files imported from outside the set through each kind of import', () => {
  const importers = new Set([outside]);
  const graph = createGraph({
    'import.ts': { import: new Map([['id', importers]]) },
    'import-as.ts': { importAs: new Map([['id', new Map([['alias', importers]])]]) },
    'import-ns.ts': { importNs: new Map([['ns', importers]]) },
    're-export.ts': { reExport: new Map([['id', importers]]) },
    're-export-as.ts': { reExportAs: new Map([['id', new Map([['alias', importers]])]]) },
    're-export-ns.ts': { reExportNs: new Map([['ns', importers]]) },
    'refs.ts': { refs: new Set(['id']) },
    'inside.ts': { import: new Map([['id', new Set([resolve('refs.ts')])]]) },
  });
  const files = createFiles(graph);

  deleteImportedFromOutside(graph, files);

  assert.deepEqual([...files], [resolve('refs.ts'), resolve('inside.ts')]);
});

test('Delete files imported from outside the set through files in the set', () => {
  const graph = createGraph({
    'leaf.ts': { import: new Map([['id', new Set([resolve('middle.ts')])]]) },
    'middle.ts': { import: new Map([['id', new Set([resolve('top.ts'), resolve('leaf.ts')])]]) },
    'sibling.ts': { import: new Map([['id', new Set([resolve('top.ts')])]]) },
    'top.ts': {
      import: new Map([
        ['id', new Set([resolve('inside.ts')])],
        ['other', new Set([resolve('inside.ts'), outside])],
      ]),
    },
    'inside.ts': { import: new Map([['id', new Set([resolve('cycle.ts')])]]) },
    'cycle.ts': { import: new Map([['id', new Set([resolve('inside.ts')])]]) },
  });
  const files = createFiles(graph);

  deleteImportedFromOutside(graph, files);

  assert.deepEqual([...files], [resolve('inside.ts'), resolve('cycle.ts')]);
});
