import {
  Visitor,
  visitorKeys,
  type Class,
  type Function as FunctionNode,
  type Program,
  type Span,
  type TSInterfaceDeclaration,
  type TSImportType,
  type TSImportTypeQualifier,
  type TSPropertySignature,
  type TSTypeName,
  type TryStatement,
  type VariableDeclarator,
  type VisitorObject,
} from 'oxc-parser';
import type { PluginVisitorObject } from '../../types/config.ts';
import { ALIAS_TAG, FIX_FLAGS, IMPORT_FLAGS, OPAQUE, SYMBOL_TYPE } from '../../constants.ts';
import type { GetImportsAndExportsOptions } from '../../types/config.ts';
import type { Fix } from '../../types/exports.ts';
import type { IssueSymbol, SymbolType } from '../../types/issues.ts';
import type { Export, ExportMember, ImportMap, ImportMaps } from '../../types/module-graph.ts';
import { addValue } from '../../util/module-graph.ts';
import { timerify } from '../../util/Performance.ts';
import { collectAugmentationRefs, getLineAndCol, getStringValue, isStringLiteral } from '../ast-nodes.ts';
import { EMPTY_TAGS } from './jsdoc.ts';
import { handleCallExpression, handleNewExpression, trackCustomElementRegistry } from './calls.ts';
import {
  handleExportAssignment,
  handleExportDefault,
  handleExportNamed,
  handleExpressionStatement,
} from './exports.ts';
import {
  getPromiseAllElements,
  handleImportExpression,
  handleImportThen,
  handleVariableDeclarator,
  markNamespaceRef,
} from './imports.ts';
import { handleJSXMemberExpression, handleMemberExpression } from './members.ts';
import { isShadowedIn } from './shadow.ts';

export type LocalImport = {
  importedName: string;
  filePath: string;
  isNamespace: boolean;
  isDynamicImport?: boolean;
  scope?: [number, number];
};

export type LocalImportRef = { id: string; import: LocalImport };

interface WalkContext {
  importerPaths: Set<string>;
  lineStarts: number[];
  skipExports: boolean;
  options: GetImportsAndExportsOptions;
  exports: Map<string, Export>;
  aliasedExports: Map<string, IssueSymbol[]>;
  specifierExportNames: Set<string>;
  scripts: Set<string>;
  addImport: (
    specifier: string,
    identifier: string | undefined,
    alias: string | undefined,
    namespace: string | undefined,
    pos: number,
    modifiers: number,
    specifierPos?: number,
    jsDocTags?: Set<string>
  ) => string | undefined;
  addNsMemberRefs: (internalImport: ImportMaps, namespace: string, member: string | string[]) => void;
  addImportAlias: (aliasName: string, id: string, _import: LocalImport) => void;
  internal: ImportMap;
  localImportMap: Map<string, LocalImport>;
  localDeclarationTypes: Map<string, SymbolType>;
  importAliases: Map<string, Set<LocalImportRef>>;
  referencedInExport: Map<string, Set<string>>;
  skipBareExprRefs: boolean;
  localRefs: Set<string> | undefined;
  destructuredExports: Set<string>;
  hasNodeModuleImport: boolean;
  hasChildProcessImport: boolean;
  childProcessNamespaces: ReadonlySet<string>;
  childProcessMethods: ReadonlyMap<string, string>;
  /** Local class names kept alive by a runtime registration (`customElements.define`, plugin-contributed `@customElement`). */
  registeredCustomElements: Set<string>;
  programFiles: Set<string>;
  entryFiles: Set<string>;
  handledImportExpressions: Set<number>;
  caughtImportExpressions: Set<number>;
  visitor: Visitor;
  getJSDocTags: (nodeStart: number) => Set<string>;
}

export interface WalkState extends WalkContext {
  filePath: string;
  sourceText: string;
  isJS: boolean;
  isModuleFile: boolean;
  handledImportExpressions: Set<number>;
  caughtTryBlockEnds: number[];
  functionCaughtTryBlockEnds: number[][];
  bareExprRefs: Set<string>;
  accessedAliases: Set<string>;
  nsContainers: Map<string, Map<string, LocalImportRef>>;
  accessedNsContainers: Set<string>;
  chainedMemberExprs: WeakSet<object>;
  currentVarDeclStart: number;
  nsRanges: [number, number][];
  memberRefsInFile: string[];
  importedRefs: Set<string> | undefined;
  scopeDepth: number;
  scopeStarts: number[];
  scopeEnds: number[];
  shadowScopes: Map<string, [number, number][]>;
  scopedImports: { name: string; end: number; prev: LocalImport | undefined }[];
  localDeclarations: Map<string, FunctionNode | Class | VariableDeclarator>;
  exportAliases: { local: string; symbol: string; pos: number }[];
  localInterfaces: Map<string, TSInterfaceDeclaration | null>;
  pendingCallRefs: Array<{
    name: string;
    exportName: string;
    seen: Set<string>;
    kind: 'callee' | 'argument';
  }>;
  pendingMemberCallRefs: Array<{ objectName: string; propertyName: string; exportName: string; seen: Set<string> }>;
  pendingRefsInType: Array<{ node: any; exportName: string; signatureOnly: boolean }>;
  /** The name of every `TSTypeReference` and `TSTypeQuery` in the file. `_collectRefsInType` records no other
   * names, so `pendingRefsInType` is only walked when one of them is an export of the file. */
  typeRefNames: Set<string>;
  /** Maps a local binding to the export name(s) it surfaces as, so a registered class is credited
   * even when exported under an alias (`export { X as Y }`, `export { X as default }`, `export default X`). */
  localToExports: Map<string, Set<string>>;
  /** Local identifiers bound to a custom-element registry (a `customElements` alias or a
   * `new CustomElementRegistry()` instance), so `<id>.define('tag', Class)` credits the class. */
  customElementRegistries: Set<string>;
  /** Enclosing class names (innermost last) and static-block nesting, to resolve `this` in a
   * `static { customElements.define('tag', this) }` self-registration. */
  classNameStack: string[];
  staticBlockDepth: number;
  addExport: (
    identifier: string,
    type: SymbolType,
    pos: number,
    members: ExportMember[],
    fix: Fix,
    isReExport: boolean,
    jsDocTags: Set<string>,
    binding?: string,
    isBindingReExport?: boolean
  ) => void;
  getFix: (start: number, end: number, flags?: number) => Fix;
  getTypeFix: (start: number, end: number) => Fix;
  collectRefsInType: (node: any, exportName: string, signatureOnly: boolean) => void;
  addRefInExport: (name: string, exportName: string) => void;
  isInNamespace: (node: Span) => boolean;
}

let state: WalkState;

const _getFix = (start: number, end: number, flags?: number): Fix =>
  state.options.isFixExports ? [start, end, flags ?? FIX_FLAGS.NONE] : undefined;

const _getTypeFix = (start: number, end: number): Fix =>
  state.options.isFixTypes ? [start, end, FIX_FLAGS.NONE] : undefined;

const _addExport = (
  identifier: string,
  type: SymbolType,
  pos: number,
  members: ExportMember[],
  fix: Fix,
  isReExport: boolean,
  jsDocTags: Set<string>,
  binding = identifier,
  isBindingReExport = false
) => {
  const item = state.exports.get(identifier);
  if (item) {
    if (members.length) for (const m of members) item.members.push(m);
    if (fix) item.fixes.push(fix);
    if (jsDocTags.size) {
      if (item.jsDocTags === EMPTY_TAGS) {
        item.jsDocTags = new Set(jsDocTags);
      } else {
        for (const t of jsDocTags) item.jsDocTags.add(t);
      }
    }
    item.isReExport = isReExport;
    item.isBindingReExport = isBindingReExport;
  } else {
    const { line, col } = getLineAndCol(state.lineStarts, pos);
    state.exports.set(identifier, {
      identifier,
      binding,
      type,
      members,
      jsDocTags,
      pos,
      line,
      col,
      hasRefsInFile: false,
      isRegistered: false,
      referencedIn: undefined,
      fixes: fix ? [fix] : [],
      isReExport,
      isBindingReExport,
    });
  }
};

const _collectRefsInType = (
  node: any,
  exportName: string,
  signatureOnly: boolean,
  seen = new Set<string>(),
  inBody = false,
  thisType?: string
): void => {
  if (!node) return;
  const type = node.type;
  if (!type) return;

  switch (type) {
    case 'Identifier':
      if (node.decorators) {
        for (const decorator of node.decorators)
          _collectRefsInType(decorator, exportName, signatureOnly, seen, inBody, thisType);
      }
      if (node.typeAnnotation)
        _collectRefsInType(node.typeAnnotation, exportName, signatureOnly, seen, inBody, thisType);
      return;
    case 'TSTypeQuery':
      if (node.exprName?.type === 'Identifier') _addRefInExport(node.exprName.name, exportName);
      return;
    case 'TSTypeReference':
      if (node.typeName?.type === 'Identifier') _addRefInExport(node.typeName.name, exportName);
      break;
    case 'TSThisType':
      if (thisType) _addRefInExport(thisType, exportName);
      return;
    case 'CallExpression': {
      const callee = node.callee;
      if (callee?.type === 'Identifier') {
        state.pendingCallRefs.push({ name: callee.name, exportName, seen, kind: 'callee' });
      } else if (
        callee?.type === 'MemberExpression' &&
        !callee.computed &&
        callee.object?.type === 'Identifier' &&
        callee.property?.type === 'Identifier'
      ) {
        state.pendingMemberCallRefs.push({
          objectName: callee.object.name,
          propertyName: callee.property.name,
          exportName,
          seen,
        });
      }
      // Only follow Identifier arguments at top level (e.g. `export const x = wrap(inner)`).
      // Inside a function body the call result usually doesn't flow into the inferred return,
      // and following would over-capture (e.g. `useReducer(reducer, …)` style).
      if (!inBody) {
        const args = node.arguments;
        if (args) {
          for (const arg of args) {
            if (arg?.type === 'Identifier') {
              state.pendingCallRefs.push({ name: arg.name, exportName, seen, kind: 'argument' });
            }
          }
        }
      }
      break;
    }
    case 'BlockStatement':
      if (signatureOnly) return;
      break;
    case 'TSAsExpression':
    case 'TSTypeAssertion':
    case 'TSSatisfiesExpression':
      if (inBody) {
        if (node.expression) _collectRefsInType(node.expression, exportName, signatureOnly, seen, inBody, thisType);
        return;
      }
      break;
    case 'VariableDeclarator':
      if (inBody) {
        if (node.init) _collectRefsInType(node.init, exportName, signatureOnly, seen, inBody, thisType);
        return;
      }
      break;
  }

  const keys = visitorKeys[type];
  if (!keys) return;
  const childInBody = inBody || type === 'BlockStatement';
  for (const key of keys) {
    const val = node[key];
    if (!val) continue;
    if (Array.isArray(val)) {
      for (const item of val) {
        if (item) _collectRefsInType(item, exportName, signatureOnly, seen, childInBody, thisType);
      }
    } else {
      _collectRefsInType(val, exportName, signatureOnly, seen, childInBody, thisType);
    }
  }
};

const _deferRefsInType = (node: any, exportName: string, signatureOnly: boolean) => {
  state.pendingRefsInType.push({ node, exportName, signatureOnly });
};

const _collectRefsInDirectMemberResult = (fn: any, exportName: string, seen: Set<string>): boolean => {
  const body = fn.body;
  if (
    body?.type !== 'MemberExpression' ||
    body.computed ||
    body.object?.type !== 'Identifier' ||
    body.property?.type !== 'Identifier'
  ) {
    return false;
  }

  const params = Array.isArray(fn.params) ? fn.params : (fn.params?.items ?? []);
  const param = params.find((param: any) => param.type === 'Identifier' && param.name === body.object.name);
  const paramType = param?.typeAnnotation?.typeAnnotation;
  if (paramType?.type !== 'TSTypeReference' || paramType.typeName?.type !== 'Identifier' || paramType.typeArguments) {
    return false;
  }

  const declaration = state.localInterfaces.get(paramType.typeName.name);
  if (!declaration || declaration.typeParameters) return false;
  const members = declaration.body.body.filter(
    (member): member is TSPropertySignature =>
      member.type === 'TSPropertySignature' &&
      !member.computed &&
      member.key?.type === 'Identifier' &&
      member.key.name === body.property.name &&
      Boolean(member.typeAnnotation)
  );
  if (members.length !== 1) return false;

  _collectRefsInType(members[0].typeAnnotation, exportName, true, seen, false, paramType.typeName.name);
  return true;
};

const _collectRefsInCallResult = (node: any, exportName: string, seen: Set<string>) => {
  const annotatedType = node.type === 'VariableDeclarator' ? node.id.typeAnnotation?.typeAnnotation : undefined;
  if (annotatedType?.type === 'TSFunctionType') {
    _collectRefsInType(annotatedType.typeParameters, exportName, true, seen);
    return _collectRefsInType(annotatedType.returnType, exportName, true, seen);
  }
  if (annotatedType) return _collectRefsInType(annotatedType, exportName, true, seen);

  const fn = node.type === 'VariableDeclarator' ? node.init : node;
  if (
    fn?.type !== 'ArrowFunctionExpression' &&
    fn?.type !== 'FunctionDeclaration' &&
    fn?.type !== 'FunctionExpression'
  ) {
    return _collectRefsInType(node, exportName, true, seen);
  }

  if (fn.returnType) {
    _collectRefsInType(fn.typeParameters, exportName, true, seen);
    return _collectRefsInType(fn.returnType, exportName, true, seen);
  }

  if (_collectRefsInDirectMemberResult(fn, exportName, seen)) return;
  _collectRefsInType(fn, exportName, true, seen);
};

const _addRefInExport = (name: string, exportName: string) => {
  const refs = state.referencedInExport.get(name);
  if (refs) refs.add(exportName);
  else state.referencedInExport.set(name, new Set([exportName]));
};

const _isInNamespace = (node: Span) =>
  state.nsRanges.length > 0 && state.nsRanges.some(([start, end]) => node.start >= start && node.end <= end);

export const isShadowed = (name: string, pos: number): boolean => isShadowedIn(state, name, pos);

const _addLocalRef = (name: string, pos: number) => {
  if (isShadowed(name, pos)) return;
  if (state.localImportMap.has(name)) (state.importedRefs ??= new Set()).add(name);
  else state.localRefs!.add(name);
};

const _splitQualifiedName = (node: TSTypeName | TSImportTypeQualifier) => {
  const members: string[] = [];
  let root = node;
  while (root.type === 'TSQualifiedName') {
    if (root.right.type === 'Identifier') members.unshift(root.right.name);
    root = root.left;
  }
  return { root, members };
};

const _addQualifiedRefs = (internalImport: ImportMaps, rootName: string, members: string[]) => {
  if (members.length === 0) {
    (internalImport.refs ??= new Set()).add(rootName);
    return;
  }
  let path = '';
  for (const member of members) {
    path = path ? `${path}.${member}` : member;
    state.addNsMemberRefs(internalImport, rootName, path);
  }
};

const _addImportType = (node: TSImportType, rootName: string | undefined, members: string[]) => {
  if (!isStringLiteral(node.source)) return;
  const specifier = getStringValue(node.source)!;
  const filePath = state.addImport(
    specifier,
    rootName,
    undefined,
    undefined,
    node.source.start,
    IMPORT_FLAGS.TYPE_ONLY
  );
  if (!filePath || !rootName) return;
  const internalImport = state.internal.get(filePath);
  if (internalImport) _addQualifiedRefs(internalImport, rootName, members);
};

const _addShadowRange = (name: string, range: [number, number]) => {
  const ranges = state.shadowScopes.get(name);
  if (ranges) ranges.push(range);
  else state.shadowScopes.set(name, [range]);
};

const _addShadow = (name: string) => {
  const i = state.scopeDepth - 1;
  _addShadowRange(name, [state.scopeStarts[i], state.scopeEnds[i]]);
};

const _collectBindingNames = (pattern: any, range: [number, number]) => {
  if (!pattern) return;
  if (pattern.type === 'Identifier') {
    _addShadowRange(pattern.name, range);
  } else if (pattern.type === 'ObjectPattern') {
    for (const prop of pattern.properties ?? []) {
      _collectBindingNames(prop.value ?? prop.argument, range);
    }
  } else if (pattern.type === 'ArrayPattern') {
    for (const el of pattern.elements ?? []) {
      _collectBindingNames(el, range);
    }
  } else if (pattern.type === 'AssignmentPattern') {
    _collectBindingNames(pattern.left, range);
  } else if (pattern.type === 'RestElement') {
    _collectBindingNames(pattern.argument, range);
  }
};

const _addParamShadows = (params: any, body: any) => {
  if (!body || !params) return;
  const range: [number, number] = [body.start, body.end];
  const items = Array.isArray(params) ? params : (params.items ?? params);
  for (const param of items) _collectBindingNames(param, range);
};

const _restoreScopedImports = (end: number) => {
  const stack = state.scopedImports;
  while (stack.length > 0 && stack[stack.length - 1].end <= end) {
    const { name, prev } = stack.pop()!;
    if (prev) state.localImportMap.set(name, prev);
    else state.localImportMap.delete(name);
  }
};

const _enterScope = (node: Span) => {
  state.scopeStarts[state.scopeDepth] = node.start;
  state.scopeEnds[state.scopeDepth] = node.end;
  state.scopeDepth++;
};

const _exitScope = (node: Span) => {
  state.scopeDepth--;
  _restoreScopedImports(node.end);
};

const coreVisitorObject: VisitorObject = {
  BlockStatement(node) {
    _enterScope(node);
  },
  'BlockStatement:exit'(node) {
    _exitScope(node);
    if (state.caughtTryBlockEnds[state.caughtTryBlockEnds.length - 1] === node.end) state.caughtTryBlockEnds.pop();
  },
  ForStatement(node) {
    _enterScope(node);
  },
  'ForStatement:exit'(node) {
    _exitScope(node);
  },
  SwitchStatement(node) {
    _enterScope(node);
  },
  'SwitchStatement:exit'(node) {
    _exitScope(node);
  },
  TSModuleDeclaration(node) {
    state.nsRanges.push([node.start, node.end]);
    if (node.kind === 'global' || !isStringLiteral(node.id)) return;
    if (state.isModuleFile) {
      const specifier = getStringValue(node.id)!;
      for (const name of collectAugmentationRefs(node))
        state.addImport(
          specifier,
          name,
          undefined,
          undefined,
          node.id.start,
          IMPORT_FLAGS.TYPE_ONLY | IMPORT_FLAGS.AUGMENT
        );
    } else if (node.body?.type === 'TSModuleBlock') {
      for (const stmt of node.body.body) {
        if (
          (stmt.type === 'ImportDeclaration' ||
            stmt.type === 'ExportAllDeclaration' ||
            stmt.type === 'ExportNamedDeclaration') &&
          stmt.source
        ) {
          state.addImport(
            stmt.source.value,
            undefined,
            undefined,
            undefined,
            stmt.source.start,
            IMPORT_FLAGS.TYPE_ONLY | IMPORT_FLAGS.OPAQUE
          );
        }
      }
    }
  },
  TSInterfaceDeclaration(node) {
    if (state.scopeDepth > 0 || state.isInNamespace(node)) return;
    const name = node.id.name;
    state.localInterfaces.set(name, state.localInterfaces.has(name) ? null : node);
  },
  ClassDeclaration(node) {
    state.classNameStack.push(node.id?.name ?? '');
    if (node.id?.name) {
      state.localDeclarationTypes.set(node.id.name, SYMBOL_TYPE.CLASS);
      state.localDeclarations.set(node.id.name, node);
      if (state.scopeDepth > 0) _addShadow(node.id.name);
    }
  },
  'ClassDeclaration:exit'() {
    state.classNameStack.pop();
  },
  ClassExpression(node) {
    state.classNameStack.push(node.id?.name ?? '');
  },
  'ClassExpression:exit'() {
    state.classNameStack.pop();
  },
  StaticBlock(node) {
    state.staticBlockDepth++;
    _enterScope(node);
  },
  'StaticBlock:exit'(node) {
    state.staticBlockDepth--;
    _exitScope(node);
  },
  FunctionDeclaration(node) {
    state.functionCaughtTryBlockEnds.push(state.caughtTryBlockEnds);
    state.caughtTryBlockEnds = [];
    if (node.id?.name) {
      state.localDeclarationTypes.set(node.id.name, SYMBOL_TYPE.FUNCTION);
      state.localDeclarations.set(node.id.name, node);
      if (state.scopeDepth > 0) _addShadow(node.id.name);
    }
    _addParamShadows(node.params, node.body);
  },
  'FunctionDeclaration:exit'() {
    state.caughtTryBlockEnds = state.functionCaughtTryBlockEnds.pop()!;
  },
  FunctionExpression(node) {
    state.functionCaughtTryBlockEnds.push(state.caughtTryBlockEnds);
    state.caughtTryBlockEnds = [];
    _addParamShadows(node.params, node.body);
  },
  'FunctionExpression:exit'() {
    state.caughtTryBlockEnds = state.functionCaughtTryBlockEnds.pop()!;
  },
  ArrowFunctionExpression(node) {
    state.functionCaughtTryBlockEnds.push(state.caughtTryBlockEnds);
    state.caughtTryBlockEnds = [];
    _addParamShadows(node.params, node.body);
  },
  'ArrowFunctionExpression:exit'(node) {
    state.caughtTryBlockEnds = state.functionCaughtTryBlockEnds.pop()!;
    _restoreScopedImports(node.end);
  },
  CatchClause(node) {
    if (node.param?.type === 'Identifier' && node.body) {
      _addShadowRange(node.param.name, [node.body.start, node.body.end]);
    }
  },
  VariableDeclaration(node) {
    state.currentVarDeclStart = node.start;
    for (const decl of node.declarations) handleVariableDeclarator(decl, node.kind === 'var', state);
    if (state.scopeDepth > 0) {
      const i = state.scopeDepth - 1;
      for (const decl of node.declarations) {
        if (decl.id.type === 'Identifier') state.localDeclarationTypes.set(decl.id.name, SYMBOL_TYPE.VARIABLE);
        _collectBindingNames(decl.id, [state.scopeStarts[i], state.scopeEnds[i]]);
      }
    } else {
      for (const decl of node.declarations) {
        if (decl.id.type === 'Identifier') {
          state.localDeclarationTypes.set(decl.id.name, SYMBOL_TYPE.VARIABLE);
          state.localDeclarations.set(decl.id.name, decl);
        }
      }
    }
  },
  TSEnumDeclaration(node) {
    if (node.id.name) state.localDeclarationTypes.set(node.id.name, SYMBOL_TYPE.ENUM);
  },
  ExportNamedDeclaration(node) {
    handleExportNamed(node, state);
  },
  ExportDefaultDeclaration(node) {
    handleExportDefault(node, state);
  },
  TSExportAssignment(node) {
    handleExportAssignment(node, state);
  },
  ExpressionStatement(node) {
    handleExpressionStatement(node, state);
  },
  VariableDeclarator(node) {
    trackCustomElementRegistry(node, state);
  },
  ImportExpression(node) {
    handleImportExpression(node, state);
  },
  TryStatement(node: TryStatement) {
    if (node.handler) state.caughtTryBlockEnds.push(node.block.end);
  },
  AwaitExpression(node) {
    if (state.caughtTryBlockEnds.length === 0) return;

    const { argument } = node;
    if (argument.type === 'ImportExpression') {
      state.caughtImportExpressions.add(argument.start);
    } else {
      const elements = getPromiseAllElements(argument);
      if (!elements) return;
      for (const element of elements) {
        if (element?.type === 'ImportExpression') state.caughtImportExpressions.add(element.start);
      }
    }
  },
  CallExpression(node) {
    handleCallExpression(node, state);
    handleImportThen(node, state);
  },
  NewExpression(node) {
    handleNewExpression(node, state);
  },
  MemberExpression(node) {
    handleMemberExpression(node, state);
  },
  JSXMemberExpression(node) {
    handleJSXMemberExpression(node, state);
  },
  ForInStatement(node) {
    _enterScope(node);
    if (node.right.type === 'Identifier' && !isShadowed(node.right.name, node.right.start)) {
      const _import = state.localImportMap.get(node.right.name);
      if (_import) {
        const internalImport = state.internal.get(_import.filePath);
        if (internalImport) {
          if (_import.isNamespace) addValue((internalImport.import ??= new Map()), OPAQUE, state.importerPaths);
          else (internalImport.enumerated ??= new Set()).add(_import.importedName);
        }
      } else state.memberRefsInFile.push(node.right.name, OPAQUE);
    }
  },
  'ForInStatement:exit'(node) {
    _exitScope(node);
  },
  ForOfStatement(node) {
    _enterScope(node);
    if (node.right.type === 'Identifier' && !isShadowed(node.right.name, node.right.start)) {
      const _import = state.localImportMap.get(node.right.name);
      if (_import?.isNamespace) {
        const internalImport = state.internal.get(_import.filePath);
        if (internalImport) addValue((internalImport.import ??= new Map()), OPAQUE, state.importerPaths);
      }
    }
  },
  'ForOfStatement:exit'(node) {
    _exitScope(node);
  },
  ArrayExpression(node) {
    for (const element of node.elements ?? []) {
      if (element?.type !== 'Identifier') continue;
      const _import = state.localImportMap.get(element.name);
      if (_import?.isNamespace) {
        const internalImport = state.internal.get(_import.filePath);
        if (internalImport) addValue((internalImport.import ??= new Map()), OPAQUE, state.importerPaths);
      }
    }
  },
  ObjectExpression(node) {
    for (const prop of node.properties) {
      if (prop.type === 'Property' && prop.value.type === 'Identifier') {
        markNamespaceRef(prop.value.name, prop.value.start, state, true);
      }
    }
  },
  ReturnStatement(node) {
    if (node.argument?.type === 'Identifier') markNamespaceRef(node.argument.name, node.argument.start, state, true);
  },
  AssignmentExpression(node) {
    if (node.right?.type === 'Identifier') markNamespaceRef(node.right.name, node.right.start, state);
  },
  SpreadElement(node) {
    if (node.argument?.type === 'Identifier') markNamespaceRef(node.argument.name, node.argument.start, state, true);
  },
  JSXSpreadAttribute(node) {
    if (node.argument.type === 'Identifier') markNamespaceRef(node.argument.name, node.argument.start, state, true);
  },
  JSXExpressionContainer(node) {
    if (node.expression.type === 'Identifier')
      markNamespaceRef(node.expression.name, node.expression.start, state, true);
  },
  TSQualifiedName(node) {
    const { root, members } = _splitQualifiedName(node);
    if (root.type === 'Identifier' && !isShadowed(root.name, root.start)) {
      const rootName = root.name;
      const _import = state.localImportMap.get(rootName);
      if (_import) {
        const internalImport = state.internal.get(_import.filePath);
        if (internalImport) _addQualifiedRefs(internalImport, rootName, members);
      } else if (members.length > 0) {
        let path = '';
        for (const member of members) {
          path = path ? `${path}.${member}` : member;
          state.memberRefsInFile.push(rootName, path);
        }
      }
    }
  },
  TSTypeReference(node) {
    if (node.typeName.type === 'Identifier') {
      const name = node.typeName.name;
      if (!state.skipExports) state.typeRefNames.add(name);
      if (!isShadowed(name, node.typeName.start)) {
        const _import = state.localImportMap.get(name);
        if (_import) {
          const internalImport = state.internal.get(_import.filePath);
          if (internalImport) (internalImport.refs ??= new Set()).add(name);
        }
      }
    }
  },
  TSTypeQuery(node) {
    if (node.exprName.type === 'Identifier') {
      const name = node.exprName.name;
      if (!state.skipExports) state.typeRefNames.add(name);
      if (!isShadowed(name, node.exprName.start)) {
        const _import = state.localImportMap.get(name);
        if (_import) {
          const internalImport = state.internal.get(_import.filePath);
          if (internalImport) (internalImport.refs ??= new Set()).add(name);
        }
      }
    }
  },
  TSImportType(node) {
    const qualifier = node.qualifier ? _splitQualifiedName(node.qualifier) : undefined;
    const rootName = qualifier?.root.type === 'Identifier' ? qualifier.root.name : undefined;
    _addImportType(node, rootName, qualifier?.members ?? []);
  },
  TSIndexedAccessType(node) {
    if (node.indexType.type !== 'TSLiteralType' || !isStringLiteral(node.indexType.literal)) return;
    let object = node.objectType;
    while (object.type === 'TSParenthesizedType') object = object.typeAnnotation;
    if (object.type !== 'TSTypeQuery' || object.exprName.type !== 'TSImportType' || object.exprName.qualifier) return;
    _addImportType(object.exprName, getStringValue(node.indexType.literal), []);
  },

  TSImportEqualsDeclaration(node) {
    if (node.moduleReference.type === 'TSExternalModuleReference') {
      const expr = node.moduleReference.expression;
      if (isStringLiteral(expr)) {
        const specifier = getStringValue(expr)!;
        const localName = node.id.name;
        const filePath = state.addImport(specifier, 'default', localName, undefined, node.id.start, IMPORT_FLAGS.NONE);
        if (filePath && localName) {
          state.localImportMap.set(localName, { importedName: 'default', filePath, isNamespace: false });
        }
      }
    } else if (node.moduleReference.type === 'TSQualifiedName') {
      const left = node.moduleReference.left;
      const right = node.moduleReference.right;
      if (left.type === 'Identifier' && right.type === 'Identifier') {
        const nsName = left.name;
        const _import = state.localImportMap.get(nsName);
        if (_import?.isNamespace) {
          const internalImport = state.internal.get(_import.filePath);
          if (internalImport) state.addNsMemberRefs(internalImport, nsName, right.name);
        }
      }
    }
  },
};

const localRefsVisitorObject: VisitorObject = {
  ClassDeclaration(node) {
    if (node.superClass?.type === 'Identifier') _addLocalRef(node.superClass.name, node.superClass.start);
    for (const impl of node.implements ?? []) {
      if (impl.expression?.type === 'Identifier') _addLocalRef(impl.expression.name, impl.expression.start);
    }
  },
  TSInterfaceDeclaration(node) {
    for (const ext of node.extends ?? []) {
      if (ext.expression?.type === 'Identifier') _addLocalRef(ext.expression.name, ext.expression.start);
    }
  },
  Property(node) {
    if (node.value?.type === 'Identifier') _addLocalRef(node.value.name, node.value.start);
  },
  ReturnStatement(node) {
    if (node.argument?.type === 'Identifier') _addLocalRef(node.argument.name, node.argument.start);
  },
  AssignmentExpression(node) {
    if (node.right?.type === 'Identifier') _addLocalRef(node.right.name, node.right.start);
  },
  SpreadElement(node) {
    if (node.argument?.type === 'Identifier') _addLocalRef(node.argument.name, node.argument.start);
  },
  ConditionalExpression(node) {
    if (node.test?.type === 'Identifier') _addLocalRef(node.test.name, node.test.start);
    if (node.consequent?.type === 'Identifier') _addLocalRef(node.consequent.name, node.consequent.start);
    if (node.alternate?.type === 'Identifier') _addLocalRef(node.alternate.name, node.alternate.start);
  },
  ArrayExpression(node) {
    for (const el of node.elements ?? []) {
      if (el?.type === 'Identifier') _addLocalRef(el.name, el.start);
    }
  },
  TemplateLiteral(node) {
    for (const expr of node.expressions ?? []) {
      if (expr.type === 'Identifier') _addLocalRef(expr.name, expr.start);
    }
  },
  BinaryExpression(node) {
    if (node.left?.type === 'Identifier') _addLocalRef(node.left.name, node.left.start);
    if (node.right?.type === 'Identifier') _addLocalRef(node.right.name, node.right.start);
  },
  LogicalExpression(node) {
    if (node.left?.type === 'Identifier') _addLocalRef(node.left.name, node.left.start);
    if (node.right?.type === 'Identifier') _addLocalRef(node.right.name, node.right.start);
  },
  UnaryExpression(node) {
    if (node.argument?.type === 'Identifier') _addLocalRef(node.argument.name, node.argument.start);
  },
  SwitchStatement(node) {
    if (node.discriminant?.type === 'Identifier') _addLocalRef(node.discriminant.name, node.discriminant.start);
    for (const c of node.cases ?? []) {
      if (c.test?.type === 'Identifier') _addLocalRef(c.test.name, c.test.start);
    }
  },
  IfStatement(node) {
    if (node.test?.type === 'Identifier') _addLocalRef(node.test.name, node.test.start);
  },
  ThrowStatement(node) {
    if (node.argument?.type === 'Identifier') _addLocalRef(node.argument.name, node.argument.start);
  },
  WhileStatement(node) {
    if (node.test?.type === 'Identifier') _addLocalRef(node.test.name, node.test.start);
  },
  DoWhileStatement(node) {
    if (node.test?.type === 'Identifier') _addLocalRef(node.test.name, node.test.start);
  },
  YieldExpression(node) {
    if (node.argument?.type === 'Identifier') _addLocalRef(node.argument.name, node.argument.start);
  },
  AwaitExpression(node) {
    if (node.argument?.type === 'Identifier') _addLocalRef(node.argument.name, node.argument.start);
  },
  ArrowFunctionExpression(node) {
    if (node.body?.type === 'Identifier') _addLocalRef(node.body.name, node.body.start);
  },
  AssignmentPattern(node) {
    if (node.right?.type === 'Identifier') _addLocalRef(node.right.name, node.right.start);
  },
  SequenceExpression(node) {
    for (const expr of node.expressions ?? []) {
      if (expr.type === 'Identifier') _addLocalRef(expr.name, expr.start);
    }
  },
  TSAsExpression(node) {
    if (node.expression?.type === 'Identifier') _addLocalRef(node.expression.name, node.expression.start);
  },
  TSSatisfiesExpression(node) {
    if (node.expression?.type === 'Identifier') _addLocalRef(node.expression.name, node.expression.start);
  },
  TSNonNullExpression(node) {
    if (node.expression?.type === 'Identifier') _addLocalRef(node.expression.name, node.expression.start);
  },
  TSTypeAssertion(node) {
    if (node.expression?.type === 'Identifier') _addLocalRef(node.expression.name, node.expression.start);
  },
  ParenthesizedExpression(node) {
    if (node.expression?.type === 'Identifier') _addLocalRef(node.expression.name, node.expression.start);
  },
  PropertyDefinition(node) {
    if (node.value?.type === 'Identifier') _addLocalRef(node.value.name, node.value.start);
  },
  ForInStatement(node) {
    if (node.right?.type === 'Identifier') _addLocalRef(node.right.name, node.right.start);
  },
  ForOfStatement(node) {
    if (node.right?.type === 'Identifier') _addLocalRef(node.right.name, node.right.start);
  },
  JSXOpeningElement(node) {
    if (node.name?.type === 'JSXIdentifier') _addLocalRef(node.name.name, node.name.start);
    for (const attr of node.attributes ?? []) {
      if (attr.type === 'JSXSpreadAttribute' && attr.argument?.type === 'Identifier')
        _addLocalRef(attr.argument.name, attr.argument.start);
    }
  },
  JSXExpressionContainer(node) {
    if (node.expression?.type === 'Identifier') _addLocalRef(node.expression.name, node.expression.start);
  },
  VariableDeclarator(node) {
    if (node.init?.type === 'Identifier') _addLocalRef(node.init.name, node.init.start);
  },
  ExpressionStatement(node) {
    if (node.expression?.type === 'Identifier') _addLocalRef(node.expression.name, node.expression.start);
  },
  CallExpression(node) {
    if (node.callee?.type === 'Identifier') _addLocalRef(node.callee.name, node.callee.start);
    for (const arg of node.arguments ?? []) {
      if (arg.type === 'Identifier') _addLocalRef(arg.name, arg.start);
    }
  },
  NewExpression(node) {
    if (node.callee?.type === 'Identifier') _addLocalRef(node.callee.name, node.callee.start);
    for (const arg of node.arguments ?? []) {
      if (arg.type === 'Identifier') _addLocalRef(arg.name, arg.start);
    }
  },
  MemberExpression(node) {
    if (node.object?.type === 'Identifier') _addLocalRef(node.object.name, node.object.start);
    if (node.computed && node.property?.type === 'Identifier') _addLocalRef(node.property.name, node.property.start);
  },
  TaggedTemplateExpression(node) {
    if (node.tag?.type === 'Identifier') _addLocalRef(node.tag.name, node.tag.start);
  },
  TSQualifiedName(node) {
    let left: TSTypeName = node;
    const parts: string[] = [];
    while (left.type === 'TSQualifiedName') {
      if (left.right.type === 'Identifier') parts.unshift(left.right.name);
      left = left.left;
    }
    if (left.type === 'Identifier') {
      const rootName = left.name;
      if (!state.localImportMap.has(rootName) && !isShadowed(rootName, left.start) && parts.length > 0) {
        state.localRefs!.add(rootName);
      }
    }
  },
  TSTypeReference(node) {
    if (node.typeName?.type === 'Identifier') {
      const name = node.typeName.name;
      if (!state.localImportMap.has(name)) _addLocalRef(name, node.typeName.start);
    }
  },
  TSTypeQuery(node) {
    if (node.exprName?.type === 'Identifier') {
      const name = node.exprName.name;
      if (!state.localImportMap.has(name)) _addLocalRef(name, node.exprName.start);
    }
  },
};

export function buildVisitor(pluginVisitorObjects: PluginVisitorObject[], includeLocalRefs?: boolean): Visitor {
  type HandlerFn = (node: never) => void;
  type HandlerMap = Record<string, HandlerFn | undefined>;
  const handlerLists = new Map<string, HandlerFn[]>();
  const coreHandlers = coreVisitorObject as HandlerMap;
  for (const key in coreHandlers) {
    const fn = coreHandlers[key];
    if (fn) handlerLists.set(key, [fn]);
  }
  const extras = includeLocalRefs
    ? [localRefsVisitorObject as HandlerMap, ...(pluginVisitorObjects as HandlerMap[])]
    : (pluginVisitorObjects as HandlerMap[]);
  for (const obj of extras) {
    for (const key in obj) {
      const fn = obj[key];
      if (!fn) continue;
      const list = handlerLists.get(key);
      if (list) list.push(fn);
      else handlerLists.set(key, [fn]);
    }
  }
  if (extras.length === 0) return new Visitor(coreVisitorObject);
  const merged: HandlerMap = {};
  for (const [key, list] of handlerLists) {
    if (list.length === 1) {
      merged[key] = list[0];
    } else {
      const fns = list;
      merged[key] = ((node: never) => {
        for (let i = 0; i < fns.length; i++) fns[i](node);
      }) as HandlerFn;
    }
  }
  return new Visitor(merged as VisitorObject);
}

const isExternalModule = (program: Program, hasModuleSyntax: boolean) => {
  if (hasModuleSyntax) return true;
  for (const node of program.body) {
    if (node.type === 'TSImportEqualsDeclaration' && node.moduleReference.type === 'TSExternalModuleReference') {
      return true;
    }
  }
  return false;
};

function walkAST(program: Program, sourceText: string, filePath: string, hasModuleSyntax: boolean, ctx: WalkContext) {
  const isJS =
    filePath.endsWith('.js') || filePath.endsWith('.mjs') || filePath.endsWith('.cjs') || filePath.endsWith('.jsx');

  state = {
    ...ctx,
    filePath,
    sourceText,
    isJS,
    isModuleFile: isExternalModule(program, hasModuleSyntax),
    bareExprRefs: new Set(),
    accessedAliases: new Set(),
    nsContainers: new Map(),
    accessedNsContainers: new Set(),
    chainedMemberExprs: new WeakSet(),
    currentVarDeclStart: -1,
    nsRanges: [],
    memberRefsInFile: [],
    importedRefs: undefined,
    scopeDepth: 0,
    scopeStarts: [],
    scopeEnds: [],
    shadowScopes: new Map(),
    scopedImports: [],
    localDeclarations: new Map(),
    exportAliases: [],
    localInterfaces: new Map(),
    pendingCallRefs: [],
    pendingMemberCallRefs: [],
    pendingRefsInType: [],
    typeRefNames: new Set(),
    localToExports: new Map(),
    customElementRegistries: new Set(),
    classNameStack: [],
    caughtTryBlockEnds: [],
    functionCaughtTryBlockEnds: [],
    staticBlockDepth: 0,
    addExport: _addExport,
    getFix: _getFix,
    getTypeFix: _getTypeFix,
    collectRefsInType: _deferRefsInType,
    addRefInExport: _addRefInExport,
    isInNamespace: _isInNamespace,
  };

  ctx.visitor.visit(program);

  for (const { local, symbol, pos } of state.exportAliases) {
    let name = local;
    let original = state.exports.get(local);
    if (!original) {
      const defaultExport = state.exports.get('default');
      if (defaultExport && (defaultExport.binding === local || state.localToExports.get(local)?.has('default'))) {
        name = 'default';
        original = defaultExport;
      }
    }
    if (!original || original.isReExport || original.jsDocTags.has(ALIAS_TAG) || name === symbol) continue;
    if (symbol === 'default' && state.specifierExportNames.has(local)) continue;
    let group = state.aliasedExports.get(name);
    if (!group) {
      group = [{ symbol: name, pos: original.pos, line: original.line, col: original.col }];
      state.aliasedExports.set(name, group);
    }
    const { line, col } = getLineAndCol(state.lineStarts, pos);
    group.push({ symbol, pos, line, col });
  }
  for (const group of state.aliasedExports.values()) group.sort((a, b) => (a.pos ?? 0) - (b.pos ?? 0));

  for (const id of state.exports.keys()) {
    if (state.typeRefNames.has(id)) {
      for (const { node, exportName, signatureOnly } of state.pendingRefsInType)
        _collectRefsInType(node, exportName, signatureOnly);
      break;
    }
  }

  while (state.pendingCallRefs.length > 0 || state.pendingMemberCallRefs.length > 0) {
    while (state.pendingCallRefs.length > 0) {
      const { name, exportName, seen, kind } = state.pendingCallRefs.pop()!;
      const decl = state.localDeclarations.get(name);
      if (!decl) continue;
      const key = `${kind}:${name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (kind === 'callee') _collectRefsInCallResult(decl, exportName, seen);
      else _collectRefsInType(decl, exportName, true, seen);
    }
    while (state.pendingMemberCallRefs.length > 0) {
      const { objectName, propertyName, exportName, seen } = state.pendingMemberCallRefs.pop()!;
      const key = `${objectName}.${propertyName}`;
      if (seen.has(key)) continue;
      const decl = state.localDeclarations.get(objectName);
      if (decl?.type !== 'VariableDeclarator' || decl.init?.type !== 'ObjectExpression') continue;
      const prop = decl.init.properties.find(
        p => p.type === 'Property' && p.key?.type === 'Identifier' && p.key.name === propertyName
      );
      if (prop?.type !== 'Property') continue;
      const fn = prop.value;
      if (fn.type !== 'ArrowFunctionExpression' && fn.type !== 'FunctionExpression') continue;
      seen.add(key);
      _collectRefsInCallResult(fn, exportName, seen);
    }
  }

  for (let i = 0; i < state.memberRefsInFile.length; i += 2) {
    const exp = state.exports.get(state.memberRefsInFile[i]);
    if (exp) {
      const id = state.memberRefsInFile[i + 1];
      for (const member of exp.members) {
        if (id === OPAQUE || member.identifier === id) member.hasRefsInFile = true;
      }
    }
  }

  for (const [aliasName, aliasSet] of state.importAliases) {
    if (!state.accessedAliases.has(aliasName)) {
      for (const alias of aliasSet) {
        if (alias.import.isNamespace) {
          const internalImport = state.internal.get(alias.import.filePath);
          if (internalImport) addValue((internalImport.import ??= new Map()), OPAQUE, state.importerPaths);
        }
      }
    }
  }

  for (const [containerName, propMap] of state.nsContainers) {
    for (const [propKey, ref] of propMap) {
      if (!state.accessedNsContainers.has(`${containerName}.${propKey}`)) {
        const internalImport = state.internal.get(ref.import.filePath);
        if (internalImport) addValue((internalImport.import ??= new Map()), OPAQUE, state.importerPaths);
      }
    }
  }

  if (!state.skipBareExprRefs) {
    for (const name of state.bareExprRefs) {
      const item = state.exports.get(name);
      if (item) item.hasRefsInFile = true;
    }
  }

  for (const name of state.registeredCustomElements) {
    const item = state.exports.get(name);
    if (item) item.isRegistered = true;
    const aliases = state.localToExports.get(name);
    if (aliases) {
      for (const exportName of aliases) {
        const aliased = state.exports.get(exportName);
        if (aliased) aliased.isRegistered = true;
      }
    }
  }

  if (state.localRefs && state.importedRefs) {
    for (const name of state.importedRefs) {
      const exportNames = state.localToExports.get(name);
      if (exportNames) for (const exportName of exportNames) state.localRefs.add(exportName);
    }
  }

  const localRefs = state.localRefs;
  state = undefined!;
  return localRefs;
}

export const _walkAST = timerify(walkAST);
