import type {
  FileNode,
  IdToFileMap,
  IdToNsToFileMap,
  ImportMap,
  ImportMaps,
  ModuleGraph,
} from '../types/module-graph.ts';

const updateImportMaps = (fromImportMaps: ImportMaps, toImportMaps: ImportMaps) => {
  if (fromImportMaps.refs?.size) {
    toImportMaps.refs ??= new Set();
    for (const id of fromImportMaps.refs) toImportMaps.refs.add(id);
  }
  if (fromImportMaps.enumerated) {
    if (!toImportMaps.enumerated) toImportMaps.enumerated = new Set();
    for (const id of fromImportMaps.enumerated) toImportMaps.enumerated.add(id);
  }
  if (fromImportMaps.import?.size) {
    toImportMaps.import ??= new Map();
    for (const [id, v] of fromImportMaps.import) addValues(toImportMaps.import, id, v);
  }
  if (fromImportMaps.importAs?.size) {
    toImportMaps.importAs ??= new Map();
    for (const [id, v] of fromImportMaps.importAs) addNsValues(toImportMaps.importAs, id, v);
  }
  if (fromImportMaps.importNs?.size) {
    toImportMaps.importNs ??= new Map();
    for (const [id, v] of fromImportMaps.importNs) addValues(toImportMaps.importNs, id, v);
  }
  if (fromImportMaps.reExport?.size) {
    toImportMaps.reExport ??= new Map();
    for (const [id, v] of fromImportMaps.reExport) addValues(toImportMaps.reExport, id, v);
  }
  if (fromImportMaps.reExportAs?.size) {
    toImportMaps.reExportAs ??= new Map();
    for (const [id, v] of fromImportMaps.reExportAs) addNsValues(toImportMaps.reExportAs, id, v);
  }
  if (fromImportMaps.reExportNs?.size) {
    toImportMaps.reExportNs ??= new Map();
    for (const [id, v] of fromImportMaps.reExportNs) addValues(toImportMaps.reExportNs, id, v);
  }
};

export const updateImportMap = (file: FileNode, importMap: ImportMap, graph: ModuleGraph) => {
  for (const [importedByFilePath, fileImportMaps] of importMap) {
    const importMaps = file.imports.internal.get(importedByFilePath);
    if (!importMaps) file.imports.internal.set(importedByFilePath, fileImportMaps);
    else updateImportMaps(fileImportMaps, importMaps);

    const importedByFile = graph.get(importedByFilePath) ?? createFileNode();
    if (!importedByFile.importedBy) importedByFile.importedBy = createImports();
    updateImportMaps(fileImportMaps, importedByFile.importedBy);

    graph.set(importedByFilePath, importedByFile);
  }
};

export const createFileNode = (): FileNode => ({
  skipExports: false,
  imports: {
    internal: new Map(),
    external: new Set(),
    externalRefs: new Set(),
    unresolved: new Set(),
    programFiles: new Set(),
    entryFiles: new Set(),
    imports: new Set(),
    subpathImports: undefined,
  },
  exports: new Map(),
  duplicates: new Set(),
  scripts: new Set(),
  importGlobs: [],
  importedBy: undefined,
  internalImportCache: undefined,
});

export const createImports = (): ImportMaps => ({
  refs: undefined,
  enumerated: undefined,
  import: undefined,
  importAs: undefined,
  importNs: undefined,
  reExport: undefined,
  reExportAs: undefined,
  reExportNs: undefined,
});

export const addValue = (map: IdToFileMap, id: string, value: string) => {
  const existing = map.get(id);
  if (existing) existing.add(value);
  else map.set(id, new Set([value]));
};

export const addNsValue = (map: IdToNsToFileMap, id: string, ns: string, value: string) => {
  const inner = map.get(id);
  if (!inner) {
    map.set(id, new Map([[ns, new Set([value])]]));
    return;
  }
  const set = inner.get(ns);
  if (set) set.add(value);
  else inner.set(ns, new Set([value]));
};

const addValues = (map: IdToFileMap, id: string, values: Set<string>) => {
  const existing = map.get(id);
  if (existing) for (const v of values) existing.add(v);
  else map.set(id, new Set(values));
};

const addNsValues = (map: IdToNsToFileMap, id: string, value: IdToFileMap) => {
  const existing = map.get(id);
  if (existing) {
    for (const [ns, v] of value) addValues(existing, ns, v);
  } else {
    const copy: IdToFileMap = new Map();
    for (const [ns, v] of value) copy.set(ns, new Set(v));
    map.set(id, copy);
  }
};
