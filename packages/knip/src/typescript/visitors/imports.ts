import type {
  ArrayExpression,
  BindingPattern,
  CallExpression,
  Expression,
  ImportExpression,
  VariableDeclarator,
} from 'oxc-parser';
import { IMPORT_FLAGS, IMPORT_STAR, OPAQUE } from '../../constants.ts';
import { addValue } from '../../util/module-graph.ts';
import { isInNodeModules } from '../../util/path.ts';
import { isCommonJSExportsRead, unwrapExpression } from '../ast-helpers.ts';
import { getStringValue, isStringLiteral } from '../ast-nodes.ts';
import { isShadowedIn } from './shadow.ts';
import type { LocalImport, WalkState } from './walk.ts';

export function markNamespaceRef(name: string, pos: number, s: WalkState, isStaticIncluded = false) {
  const _import = s.localImportMap.get(name);
  if (!_import?.isNamespace || !(_import.isDynamicImport || isStaticIncluded)) return;
  if (isShadowedIn(s, name, pos)) return;
  const internalImport = s.internal.get(_import.filePath);
  if (!internalImport) return;
  if (_import.isDynamicImport) addValue((internalImport.import ??= new Map()), OPAQUE, s.importerPaths);
  else (internalImport.refs ??= new Set()).add(name);
}

const getBlockScope = (s: WalkState): [number, number] | undefined => {
  const i = s.scopeDepth - 1;
  return i < 0 ? undefined : [s.scopeStarts[i], s.scopeEnds[i]];
};

const bindLocalImport = (name: string, entry: LocalImport, isVar: boolean, s: WalkState) => {
  if (entry.scope && !isVar) s.scopedImports.push({ name, end: entry.scope[1], prev: s.localImportMap.get(name) });
  s.localImportMap.set(name, entry);
};

const setDynamicNamespace = (
  name: string,
  filePath: string,
  scope: [number, number] | undefined,
  isVar: boolean,
  s: WalkState
) => {
  bindLocalImport(
    name,
    { importedName: IMPORT_STAR, filePath, isNamespace: true, isDynamicImport: true, scope },
    isVar,
    s
  );
};

export function getPromiseAllElements(expression: Expression): ArrayExpression['elements'] | undefined {
  if (
    expression.type === 'CallExpression' &&
    expression.callee.type === 'MemberExpression' &&
    !expression.callee.computed &&
    expression.callee.object.type === 'Identifier' &&
    expression.callee.object.name === 'Promise' &&
    expression.callee.property.name === 'all' &&
    expression.arguments[0]?.type === 'ArrayExpression'
  ) {
    return expression.arguments[0].elements;
  }
}

export function handleVariableDeclarator(node: VariableDeclarator, isVar: boolean, s: WalkState) {
  const init = node.init;
  if (!init) return;
  let importExpr: ImportExpression | null = null;
  if (init.type === 'AwaitExpression' && init.argument.type === 'ImportExpression') {
    importExpr = init.argument;
  } else if (init.type === 'ImportExpression') {
    importExpr = init;
  }

  if (importExpr && isStringLiteral(importExpr.source)) {
    const caughtFlag =
      init.type === 'AwaitExpression' && s.caughtTryBlockEnds.length > 0 ? IMPORT_FLAGS.CAUGHT : IMPORT_FLAGS.NONE;
    handleDynamicImportBinding(
      node.id,
      importExpr,
      init.type === 'AwaitExpression',
      caughtFlag,
      getBlockScope(s),
      isVar,
      s
    );
    return;
  }

  const requireInit = unwrapExpression(init);
  if (s.commonJSExportRefs && node.id.type === 'ObjectPattern' && isCommonJSExportsRead(requireInit)) {
    for (const prop of node.id.properties) {
      if (prop.type !== 'Property') continue;
      const name = !prop.computed && prop.key.type === 'Identifier' ? prop.key.name : getStringValue(prop.key);
      if (name) s.commonJSExportRefs.add(name);
    }
    return;
  }

  if (
    requireInit.type === 'CallExpression' &&
    requireInit.callee.type === 'Identifier' &&
    requireInit.callee.name === 'require' &&
    requireInit.arguments.length === 1 &&
    isStringLiteral(requireInit.arguments[0])
  ) {
    const specifier = getStringValue(requireInit.arguments[0])!;
    const reqTags = s.currentVarDeclStart >= 0 ? s.getJSDocTags(s.currentVarDeclStart) : undefined;
    if (node.id.type === 'ObjectPattern') {
      for (const prop of node.id.properties) {
        if (prop.type === 'Property') {
          const importedName =
            prop.key?.type === 'Identifier'
              ? prop.key.name
              : prop.key?.type === 'Literal' && typeof prop.key.value === 'string'
                ? prop.key.value
                : undefined;
          const localName = prop.value?.type === 'Identifier' ? prop.value.name : importedName;
          const alias = localName !== importedName ? localName : undefined;
          s.addImport(
            specifier,
            importedName,
            alias,
            undefined,
            prop.key?.start ?? prop.start,
            IMPORT_FLAGS.NONE,
            undefined,
            reqTags
          );
        } else if (prop.type === 'RestElement' && prop.argument?.type === 'Identifier') {
          s.addImport(
            specifier,
            IMPORT_STAR,
            prop.argument.name,
            undefined,
            prop.start,
            IMPORT_FLAGS.NONE,
            undefined,
            reqTags
          );
        }
      }
    } else if (node.id.type === 'Identifier') {
      s.addImport(
        specifier,
        'default',
        node.id.name,
        undefined,
        requireInit.arguments[0].start,
        IMPORT_FLAGS.NONE,
        undefined,
        reqTags
      );
    } else {
      s.addImport(
        specifier,
        undefined,
        undefined,
        undefined,
        requireInit.arguments[0].start,
        IMPORT_FLAGS.SIDE_EFFECTS,
        undefined,
        reqTags
      );
    }
    return;
  }

  const imports = init.type === 'AwaitExpression' ? getPromiseAllElements(init.argument) : undefined;
  if (imports && node.id.type === 'ArrayPattern') {
    const bindings = node.id.elements;
    for (let i = 0; i < imports.length; i++) {
      const imp = imports[i];
      if (imp?.type === 'SpreadElement') break;
      const binding = bindings[i];
      if (imp?.type === 'ImportExpression' && isStringLiteral(imp.source)) {
        const caughtFlag = s.caughtTryBlockEnds.length > 0 ? IMPORT_FLAGS.CAUGHT : IMPORT_FLAGS.NONE;
        if (binding?.type === 'ObjectPattern' || binding?.type === 'Identifier') {
          handleDynamicImportBinding(binding, imp, true, caughtFlag, getBlockScope(s), isVar, s);
        } else {
          s.handledImportExpressions.add(imp.start);
          s.addImport(
            getStringValue(imp.source)!,
            undefined,
            undefined,
            undefined,
            imp.source.start,
            IMPORT_FLAGS.DYNAMIC | IMPORT_FLAGS.SIDE_EFFECTS | caughtFlag
          );
        }
      }
    }
  }

  if (node.id.type === 'Identifier') {
    const aliasName = node.id.name;
    const registerAlias = (expr: Expression) => {
      if (expr?.type === 'Identifier') {
        const _import = s.localImportMap.get(expr.name);
        if (_import?.isDynamicImport && isShadowedIn(s, expr.name, expr.start)) return;
        if (_import) {
          s.addImportAlias(aliasName, expr.name, _import);
          if (_import.isNamespace) {
            const internalImport = s.internal.get(_import.filePath);
            if (internalImport) {
              if (_import.isDynamicImport) addValue((internalImport.import ??= new Map()), OPAQUE, s.importerPaths);
              else (internalImport.refs ??= new Set()).add(expr.name);
            }
          }
        }
      }
    };
    if (init.type === 'ConditionalExpression') {
      registerAlias(init.consequent);
      registerAlias(init.alternate);
    } else if (init.type === 'Identifier') {
      registerAlias(init);
    }

    if (init.type === 'ObjectExpression') {
      for (const prop of init.properties) {
        if (prop.type === 'SpreadElement' && prop.argument?.type === 'Identifier') {
          const _import = s.localImportMap.get(prop.argument.name);
          if (_import && !(_import.isDynamicImport && isShadowedIn(s, prop.argument.name, prop.argument.start))) {
            s.addImportAlias(aliasName, prop.argument.name, _import);
            if (_import.isNamespace) {
              const internalImport = s.internal.get(_import.filePath);
              if (internalImport) (internalImport.refs ??= new Set()).add(prop.argument.name);
            }
          }
        }
        if (
          prop.type === 'Property' &&
          !prop.computed &&
          prop.value?.type === 'Identifier' &&
          prop.key?.type === 'Identifier'
        ) {
          const nsName = prop.value.name;
          const _import = s.localImportMap.get(nsName);
          if (_import?.isNamespace && !(_import.isDynamicImport && isShadowedIn(s, nsName, prop.value.start))) {
            const internalImport = s.internal.get(_import.filePath);
            if (internalImport) (internalImport.refs ??= new Set()).add(nsName);
            let map = s.nsContainers.get(aliasName);
            if (!map) {
              map = new Map();
              s.nsContainers.set(aliasName, map);
            }
            map.set(prop.key.name, { id: nsName, import: _import });
          }
        }
      }
    }
  }

  if (node.id.type === 'ObjectPattern') {
    let rootName: string | undefined;
    let memberPath: string[] = [];
    if (init.type === 'Identifier') {
      rootName = init.name;
    } else if (init.type === 'MemberExpression' && !init.computed) {
      const parts: string[] = [];
      let cur: Expression = init;
      while (cur.type === 'MemberExpression' && !cur.computed && cur.property.type === 'Identifier') {
        parts.unshift(cur.property.name);
        cur = cur.object;
      }
      if (cur.type === 'Identifier') {
        rootName = cur.name;
        memberPath = parts;
      }
    }
    if (rootName) {
      const _import = s.localImportMap.get(rootName);
      if (_import) {
        const internalImport = s.internal.get(_import.filePath);
        if (internalImport) {
          if (_import.isDynamicImport && memberPath.length === 0) {
            for (const prop of node.id.properties) {
              if (prop.type === 'Property' && prop.key?.type === 'Identifier') {
                addValue((internalImport.import ??= new Map()), prop.key.name, s.importerPaths);
              } else if (prop.type === 'RestElement') {
                addValue((internalImport.import ??= new Map()), OPAQUE, s.importerPaths);
              }
            }
          } else if (!_import.isDynamicImport) {
            const ns = _import.isNamespace ? rootName : _import.importedName;
            const prefix = [ns, ...memberPath].join('.');
            const isNsRoot = _import.isNamespace && memberPath.length === 0;
            for (const prop of node.id.properties) {
              if (prop.type === 'Property' && prop.key?.type === 'Identifier') {
                (internalImport.refs ??= new Set()).add(`${prefix}.${prop.key.name}`);
              } else if (prop.type === 'RestElement' && isNsRoot) {
                addValue((internalImport.import ??= new Map()), OPAQUE, s.importerPaths);
              }
            }
          }
        }
      }
    }

    for (const prop of node.id.properties) {
      if (prop.type === 'Property' && prop.value?.type === 'AssignmentPattern') {
        const defaultValue = prop.value.right;
        if (defaultValue?.type === 'Identifier') {
          const _import = s.localImportMap.get(defaultValue.name);
          if (_import) {
            const internalImport = s.internal.get(_import.filePath);
            if (internalImport) {
              if (_import.isNamespace) addValue((internalImport.import ??= new Map()), OPAQUE, s.importerPaths);
              else (internalImport.refs ??= new Set()).add(defaultValue.name);
            }
            if (prop.value.left?.type === 'Identifier') {
              s.addImportAlias(prop.value.left.name, defaultValue.name, _import);
            }
          }
        }
      }
    }
  }
}

function handleDynamicImportBinding(
  id: BindingPattern,
  importExpr: ImportExpression,
  isAwaited: boolean,
  caughtFlag: number,
  scope: [number, number] | undefined,
  isVar: boolean,
  s: WalkState
) {
  s.handledImportExpressions.add(importExpr.start);
  const specifier = getStringValue(importExpr.source)!;
  const resolved = s.resolveModule(specifier, s.filePath);
  const internalPath =
    resolved && !resolved.isExternalLibraryImport && !isInNodeModules(resolved.resolvedFileName)
      ? resolved.resolvedFileName
      : undefined;
  if (id.type === 'ObjectPattern') {
    for (const prop of id.properties) {
      if (prop.type === 'Property') {
        const importedName =
          prop.key?.type === 'Identifier'
            ? prop.key.name
            : prop.key?.type === 'Literal' && typeof prop.key.value === 'string'
              ? prop.key.value
              : undefined;
        const localName = prop.value?.type === 'Identifier' ? prop.value.name : importedName;
        const alias = localName !== importedName ? localName : undefined;
        s.addImport(
          specifier,
          importedName,
          alias,
          undefined,
          prop.key?.start ?? prop.start,
          IMPORT_FLAGS.DYNAMIC | caughtFlag
        );
        if (internalPath && importedName && prop.value?.type === 'Identifier') {
          bindLocalImport(
            prop.value.name,
            { importedName, filePath: internalPath, isNamespace: false, scope },
            isVar,
            s
          );
        }
      } else if (prop.type === 'RestElement' && prop.argument?.type === 'Identifier') {
        s.addImport(
          specifier,
          IMPORT_STAR,
          prop.argument.name,
          undefined,
          prop.start,
          IMPORT_FLAGS.DYNAMIC | caughtFlag
        );
        if (internalPath) {
          setDynamicNamespace(prop.argument.name, internalPath, scope, isVar, s);
        }
      }
    }
  } else if (id.type === 'Identifier') {
    if (isAwaited) {
      s.addImport(specifier, 'default', id.name, undefined, importExpr.source.start, IMPORT_FLAGS.DYNAMIC | caughtFlag);
      if (internalPath) {
        setDynamicNamespace(id.name, internalPath, scope, isVar, s);
      }
    } else {
      s.addImport(
        specifier,
        undefined,
        undefined,
        undefined,
        importExpr.source.start,
        IMPORT_FLAGS.DYNAMIC | IMPORT_FLAGS.OPAQUE | caughtFlag
      );
    }
  } else {
    s.addImport(
      specifier,
      undefined,
      undefined,
      undefined,
      importExpr.source.start,
      IMPORT_FLAGS.DYNAMIC | IMPORT_FLAGS.OPAQUE | caughtFlag
    );
  }
}

export function handleImportThen(node: CallExpression, s: WalkState) {
  const callee = node.callee;
  if (callee.type !== 'MemberExpression' || callee.computed || callee.property.name !== 'then') return;
  if (callee.object.type !== 'ImportExpression' || !isStringLiteral(callee.object.source)) return;
  const fn = node.arguments[0];
  if (fn?.type !== 'ArrowFunctionExpression' && fn?.type !== 'FunctionExpression') return;
  const param = fn.params[0];
  if (param?.type !== 'Identifier' && param?.type !== 'ObjectPattern') return;
  const caughtFlag = s.caughtImportExpressions.has(callee.object.start) ? IMPORT_FLAGS.CAUGHT : IMPORT_FLAGS.NONE;
  const body = fn.body ?? fn;
  handleDynamicImportBinding(param, callee.object, true, caughtFlag, [body.start, body.end], false, s);
}

export function handleImportExpression(node: ImportExpression, s: WalkState) {
  if (s.handledImportExpressions.has(node.start)) return;
  const specifier = getStringValue(node.source);
  if (specifier) {
    const caughtFlag = s.caughtImportExpressions.has(node.start) ? IMPORT_FLAGS.CAUGHT : IMPORT_FLAGS.NONE;
    s.addImport(
      specifier,
      undefined,
      undefined,
      undefined,
      node.source.start,
      IMPORT_FLAGS.DYNAMIC | IMPORT_FLAGS.OPAQUE | caughtFlag
    );
  }
}
