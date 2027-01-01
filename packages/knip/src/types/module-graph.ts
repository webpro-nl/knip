import type { Fix, Fixes } from './exports.ts';
import type { IssueSymbol, SymbolType } from './issues.ts';

export type Identifier = string;
type FilePath = string;
type NamespaceOrAlias = string;

type Reference = string;
type References = Set<Reference>;

type Tags = Set<string>;

export interface Position {
  pos: number;
  line: number;
  col: number;
}

export type IdToFileMap = Map<Identifier, Set<FilePath>>;
export type IdToNsToFileMap = Map<Identifier, Map<NamespaceOrAlias, Set<FilePath>>>;

export type ImportMaps = {
  /** Usage references cq. property-access patterns on imports ("default", "named", "NS.member", "alias.sub", "enum.member", etc.); NOT mere import usage */
  refs: References | undefined;
  /**
   * Identifiers fully consumed via `Object.{keys,values,entries,getOwnPropertyNames}(id)` — provably uses all members.
   * `id.__opaque` is an identifier passed to any other call: uses all members of an enum, says nothing about other exports.
   */
  enumerated: References | undefined;
  /** Identifiers imported from this file */
  import: IdToFileMap | undefined;
  /** Identifiers imported with alias (id → alias → files) */
  importAs: IdToNsToFileMap | undefined;
  /** Namespace imports of this file */
  importNs: IdToFileMap | undefined;
  /** Identifiers re-exported (not directly imported) */
  reExport: IdToFileMap | undefined;
  /** Namespace re-exports */
  reExportNs: IdToFileMap | undefined;
  /** Irregular re-exports: id → namespace/alias → source files */
  reExportAs: IdToNsToFileMap | undefined;
};

export type ImportMap = Map<FilePath, ImportMaps>;

export interface Import extends Position {
  readonly specifier: string;
  readonly filePath: string | undefined;
  readonly identifier: string | undefined;
  readonly alias: string | undefined;
  readonly isTypeOnly: boolean;
  readonly modifiers: number;
  readonly jsDocTags: Tags | undefined;
}

export interface ExternalRef {
  readonly specifier: string;
  readonly identifier: string | undefined;
}

export interface Export extends Position {
  readonly identifier: Identifier;
  readonly binding: Identifier;
  readonly type: SymbolType;
  readonly members: ExportMember[];
  jsDocTags: Tags;
  hasRefsInFile: boolean;
  /** Kept alive by an in-module runtime registration (custom element `@customElement`/`customElements.define`), not by an import. */
  isRegistered: boolean;
  referencedIn: Set<string> | undefined;
  readonly fixes: Fixes;
  isReExport: boolean;
  isBindingReExport: boolean;
  classMembers?: ClassMember[];
}

export interface ClassMember extends Position {
  readonly identifier: Identifier;
  readonly decorators: string[];
  readonly jsDocTags: Tags;
}

export interface ExportMember extends Position {
  readonly identifier: Identifier;
  readonly type: SymbolType;
  readonly fix: Fix;
  jsDocTags: Tags;
  readonly flags: number;
  hasRefsInFile: boolean;
}

type ExportMap = Map<Identifier, Export>;

export type Imports = Set<Import>;

export type FileNode = {
  skipExports: boolean;
  imports: {
    readonly internal: ImportMap;
    readonly external: Set<Import>;
    readonly externalRefs: Set<ExternalRef>;
    unresolved: Set<Import>;
    readonly programFiles: Set<FilePath>;
    readonly entryFiles: Set<FilePath>;
    readonly imports: Imports;
    readonly subpathImports: Map<string, string | undefined> | undefined;
  };
  exports: ExportMap;
  duplicates: Iterable<Array<IssueSymbol>>;
  scripts: Set<string>;
  importGlobs: ImportGlob[];
  /** Aggregation of other files importing this file's exports */
  importedBy: undefined | ImportMaps;
  internalImportCache: undefined | ImportMap;
};

export interface ImportGlob {
  patterns: string[];
  base?: string;
  cwd?: string;
  filter?: RegExp;
  analyzeExports?: boolean;
}

export type ModuleGraph = Map<FilePath, FileNode>;
