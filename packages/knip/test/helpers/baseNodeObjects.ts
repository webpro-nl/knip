import type { Export, Import } from '../../src/types/module-graph.ts';
import { createFileNode, createImports } from '../../src/util/module-graph.ts';

export const baseImportMaps = createImports();

export const baseFileNode = { ...createFileNode(), importedBy: baseImportMaps };

export const baseExport: Export = {
  identifier: 'identifier',
  binding: 'identifier',
  pos: 0,
  line: 1,
  col: 0,
  type: 'unknown',
  members: [],
  jsDocTags: new Set(),
  hasRefsInFile: false,
  isRegistered: false,
  referencedIn: new Set(),
  isReExport: false,
  isBindingReExport: false,
  fixes: [],
};

export const getBaseImport = (filePath: Import['filePath']): Import => ({
  specifier: './module-1',
  filePath,
  identifier: 'identifier',
  alias: undefined,
  isTypeOnly: false,
  modifiers: 0,
  pos: 0,
  line: 0,
  col: 0,
  jsDocTags: undefined,
});
