import type { FileNode, Identifier, ImportMaps, ModuleGraph } from '../../types/module-graph.ts';
import { substringBefore } from '../../util/string.ts';
import { CONTINUE } from '../constants.ts';
import type { Via } from '../walk-down.ts';
import { walkDown } from '../walk-down.ts';

export interface ExportsTreeNode {
  filePath: string;
  identifier: string;
  originalId: string | undefined;
  via: Via | 'referencedIn' | undefined;
  refs: string[];
  isEntry: boolean;
  children: ExportsTreeNode[];
}

export const buildExportsTree = (
  graph: ModuleGraph,
  entryPaths: Set<string>,
  options: { filePath?: string; identifier?: Identifier }
) => {
  const traces: ExportsTreeNode[] = [];

  const processFile = (filePath: string, file: FileNode) => {
    for (const exportId of options.identifier ? [options.identifier] : file.exports.keys()) {
      if (!options.identifier || file.exports.has(exportId)) {
        const trace = buildExportTree(graph, entryPaths, filePath, exportId);
        if (trace) traces.push(trace);
      }
    }
  };

  if (options.filePath) {
    const file = graph.get(options.filePath);
    if (file) processFile(options.filePath, file);
  } else {
    for (const [filePath, file] of graph) processFile(filePath, file);
  }

  return traces;
};

const buildExportTree = (
  graph: ModuleGraph,
  entryPaths: Set<string>,
  filePath: string,
  identifier: string
): ExportsTreeNode => {
  const file = graph.get(filePath);

  const rootNode: ExportsTreeNode = {
    filePath,
    identifier,
    refs: filterRefs(file?.importedBy?.refs, identifier),
    isEntry: entryPaths.has(filePath),
    children: [],
    originalId: undefined,
    via: undefined,
  };

  const nodeMap = new Map<string, ExportsTreeNode>();
  nodeMap.set(`${filePath}:${identifier}`, rootNode);

  walkDown(
    graph,
    filePath,
    identifier,
    (sourceFile, sourceId, importingFile, id, isEntry, via) => {
      const importMaps = graph.get(importingFile)?.imports.internal.get(sourceFile);
      const importRefs = importMaps?.refs;
      const ns = substringBefore(id, '.');
      if (via === 'importNS' && !hasRelevantRef(importRefs, id) && !isNsReExported(importMaps, ns)) return CONTINUE;
      const key = `${importingFile}:${id}`;
      const isRenamed = via.endsWith('As') && sourceId !== ns;
      const refs = filterRefs(importRefs, id);
      const existingNode = nodeMap.get(key);
      const childNode = existingNode ?? {
        filePath: importingFile,
        identifier: id,
        originalId: isRenamed ? sourceId : undefined,
        via,
        refs,
        isEntry,
        children: [],
      };
      nodeMap.set(key, childNode);
      let parentNode = nodeMap.get(`${sourceFile}:${sourceId}`);
      if (!parentNode) {
        for (const [k, v] of nodeMap) {
          if (k.startsWith(`${sourceFile}:${sourceId}.`) || k === `${sourceFile}:${sourceId}`) {
            parentNode = v;
            break;
          }
        }
      }
      const parent = parentNode ?? rootNode;
      if (existingNode && reaches(existingNode, parent)) return CONTINUE;
      parent.children.push(childNode);
      return CONTINUE;
    },
    entryPaths
  );

  pruneReExportStarOnlyBranches(rootNode);

  return rootNode;
};

const reaches = (node: ExportsTreeNode, target: ExportsTreeNode): boolean => {
  if (node === target) return true;
  for (const child of node.children) if (reaches(child, target)) return true;
  return false;
};

const filterRefs = (refs: Set<string> | undefined, id: string): string[] => {
  if (!refs) return [];
  return Array.from(refs).filter(ref => id === ref || id.startsWith(`${ref}.`) || ref.startsWith(`${id}.`));
};

const hasRelevantRef = (refs: Set<string> | undefined, id: string): boolean => {
  if (!refs || refs.size === 0) return false;
  return Array.from(refs).some(ref => ref === id || ref.startsWith(`${id}.`));
};

const isNsReExported = (importMaps: ImportMaps | undefined, ns: string): boolean => {
  if (!importMaps) return false;
  return !!(importMaps.reExportAs?.has(ns) || importMaps.reExportNs?.has(ns));
};

const hasNonReExportStar = (node: ExportsTreeNode): boolean => {
  if (node.via && node.via !== 'reExportStar') return true;
  return node.children.some(child => hasNonReExportStar(child));
};

const pruneReExportStarOnlyBranches = (node: ExportsTreeNode): void => {
  node.children = node.children.filter(child => hasNonReExportStar(child));
  for (const child of node.children) pruneReExportStarOnlyBranches(child);
};
