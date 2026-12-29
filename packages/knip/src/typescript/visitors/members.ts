import type { ImportExpression, MemberExpression, JSXMemberExpression } from 'oxc-parser';
import { IMPORT_FLAGS, OPAQUE } from '../../constants.ts';
import type { ImportMaps } from '../../types/module-graph.ts';
import { addValue } from '../../util/module-graph.ts';
import { isCommonJSExportsRead, unwrapExpression } from '../ast-helpers.ts';
import { getStringValue, isStringLiteral } from '../ast-nodes.ts';
import { isShadowedIn } from './shadow.ts';
import type { WalkState } from './walk.ts';

const chainNames: string[] = [];

function markWholeObjectRead(internalImport: ImportMaps, id: string) {
  (internalImport.enumerated ??= new Set()).add(id);
}

function isNumericKey(value: string | undefined) {
  return value != null && Number.isFinite(Number(value)) && String(Number(value)) === value;
}

function getMemberName(node: MemberExpression) {
  if (!node.computed) return node.property.type === 'Identifier' ? node.property.name : undefined;
  return getStringValue(node.property);
}

function handleAwaitedImportMember(node: MemberExpression, importExpr: ImportExpression, s: WalkState) {
  const specifier = getStringValue(importExpr.source);
  const memberName = getMemberName(node);
  if (!specifier || !memberName || s.handledImportExpressions.has(importExpr.start)) return;
  s.handledImportExpressions.add(importExpr.start);
  const caughtFlag = s.caughtTryBlockEnds.length > 0 ? IMPORT_FLAGS.CAUGHT : IMPORT_FLAGS.NONE;
  s.addImport(specifier, memberName, undefined, undefined, importExpr.source.start, IMPORT_FLAGS.DYNAMIC | caughtFlag);
  const resolved = s.resolveModule(specifier, s.filePath);
  const internalImport = resolved && s.internal.get(resolved.resolvedFileName);
  if (internalImport) markWholeObjectRead(internalImport, memberName);
}

export function handleMemberExpression(node: MemberExpression, s: WalkState) {
  const object = unwrapExpression(node.object);
  if (
    object.type === 'CallExpression' &&
    object.callee.type === 'Identifier' &&
    object.callee.name === 'require' &&
    object.arguments.length === 1 &&
    isStringLiteral(object.arguments[0]) &&
    !s.handledImportExpressions.has(object.start)
  ) {
    const memberName = getMemberName(node);
    if (memberName) {
      const specifier = getStringValue(object.arguments[0])!;
      const reqTags = s.currentVarDeclStart >= 0 ? s.getJSDocTags(s.currentVarDeclStart) : undefined;
      s.addImport(
        specifier,
        memberName,
        undefined,
        undefined,
        object.arguments[0].start,
        IMPORT_FLAGS.NONE,
        undefined,
        reqTags
      );
    }
    return;
  }

  if (object.type === 'AwaitExpression' && object.argument.type === 'ImportExpression') {
    handleAwaitedImportMember(node, object.argument, s);
    return;
  }

  if (s.commonJSExportRefs && node !== s.commonJSExportTarget && isCommonJSExportsRead(node.object)) {
    const memberName = getMemberName(node);
    if (memberName) s.commonJSExportRefs.add(memberName);
  }

  if (
    node.object.type === 'MemberExpression' &&
    node.object.object.type === 'MemberExpression' &&
    !node.computed &&
    node.property.type === 'Identifier'
  ) {
    s.chainedMemberExprs.add(node.object);
  }

  if (node.object.type === 'Identifier') {
    const localName = node.object.name;
    const shadowed = isShadowedIn(s, localName, node.object.start);
    const _import = !shadowed ? s.localImportMap.get(localName) : undefined;
    if (_import) {
      const internalImport = s.internal.get(_import.filePath);
      if (internalImport) {
        let memberName: string | undefined;
        if (node.computed === false && node.property.type === 'Identifier') {
          memberName = node.property.name;
        } else if (node.computed && isStringLiteral(node.property)) {
          const value = getStringValue(node.property);
          if (!_import.isNamespace && isNumericKey(value)) {
            markWholeObjectRead(internalImport, _import.importedName);
            return;
          }
          memberName = value;
        } else if (node.computed && _import.isNamespace) {
          addValue((internalImport.import ??= new Map()), OPAQUE, s.importerPaths);
          return;
        } else if (node.computed) {
          markWholeObjectRead(internalImport, _import.importedName);
          return;
        }
        if (memberName) {
          if (_import.isDynamicImport) {
            addValue((internalImport.import ??= new Map()), memberName, s.importerPaths);
          } else {
            s.addNsMemberRefs(internalImport, localName, memberName);
          }
        }
      }
    } else if (!shadowed) {
      const memberName =
        node.computed === false && node.property.type === 'Identifier' ? node.property.name : undefined;
      if (memberName) {
        s.memberRefsInFile.push(localName, memberName);
      }
    }

    const aliases = s.importAliases.get(localName);
    if (aliases) {
      s.accessedAliases.add(localName);
      let memberName: string | undefined;
      let isWholeRead = false;
      if (node.computed === false && node.property.type === 'Identifier') {
        memberName = node.property.name;
      } else if (node.computed && isStringLiteral(node.property)) {
        const value = getStringValue(node.property);
        if (isNumericKey(value)) isWholeRead = true;
        else memberName = value;
      } else if (node.computed) {
        isWholeRead = true;
      }
      for (const alias of aliases) {
        const internalImport = s.internal.get(alias.import.filePath);
        if (!internalImport) continue;
        if (isWholeRead) {
          markWholeObjectRead(internalImport, alias.import.importedName);
        } else if (memberName) {
          s.addNsMemberRefs(internalImport, alias.id, memberName);
        }
      }
    }
  }

  if (
    node.computed &&
    node.object.type === 'MemberExpression' &&
    !node.object.computed &&
    node.object.object.type === 'Identifier' &&
    node.object.property.type === 'Identifier'
  ) {
    const rootName = node.object.object.name;
    if (!isShadowedIn(s, rootName, node.object.object.start)) {
      const _import = s.localImportMap.get(rootName);
      if (_import?.isNamespace) {
        const internalImport = s.internal.get(_import.filePath);
        if (internalImport) {
          const mid = node.object.property.name;
          const value = isStringLiteral(node.property) ? getStringValue(node.property) : undefined;
          if (value !== undefined && !isNumericKey(value))
            s.addNsMemberRefs(internalImport, rootName, `${mid}.${value}`);
          else markWholeObjectRead(internalImport, mid);
        }
      }
    }
  }

  if (
    node.object.type === 'MemberExpression' &&
    !node.object.computed &&
    node.object.object.type === 'Identifier' &&
    node.object.property.type === 'Identifier' &&
    !node.computed &&
    node.property.type === 'Identifier'
  ) {
    const rootName = node.object.object.name;
    if (!isShadowedIn(s, rootName, node.object.object.start)) {
      const _import = s.localImportMap.get(rootName);
      if (_import) {
        const internalImport = s.internal.get(_import.filePath);
        if (internalImport) {
          const mid = node.object.property.name;
          if (_import.isDynamicImport) {
            s.addNsMemberRefs(internalImport, mid, node.property.name);
          } else {
            s.addNsMemberRefs(internalImport, rootName, mid);
            if (!s.chainedMemberExprs.has(node)) {
              s.addNsMemberRefs(internalImport, rootName, `${mid}.${node.property.name}`);
            }
          }
        }
        if (!_import.isNamespace) {
          const mid = node.object.property.name;
          const _import = s.localImportMap.get(mid);
          if (_import) {
            const midImport = s.internal.get(_import.filePath);
            if (midImport) s.addNsMemberRefs(midImport, mid, node.property.name);
          }
        }
      } else {
        const mid = node.object.property.name;
        s.memberRefsInFile.push(rootName, mid, rootName, `${mid}.${node.property.name}`);
      }
    }
  }

  if (
    node.object.type === 'MemberExpression' &&
    node.object.object.type === 'MemberExpression' &&
    !s.chainedMemberExprs.has(node)
  ) {
    chainNames.length = 0;
    let root: MemberExpression['object'] = node;
    while (root.type === 'MemberExpression' && !root.computed && root.property.type === 'Identifier') {
      chainNames.push(root.property.name);
      root = root.object;
    }
    if (root.type === 'Identifier' && !isShadowedIn(s, root.name, root.start)) {
      const _import = s.localImportMap.get(root.name);
      const internalImport = _import && s.internal.get(_import.filePath);
      if (internalImport || !_import) {
        let path = '';
        for (let i = chainNames.length - 1; i >= 0; i--) {
          path = path ? `${path}.${chainNames[i]}` : chainNames[i];
          if (internalImport) s.addNsMemberRefs(internalImport, root.name, path);
          else s.memberRefsInFile.push(root.name, path);
        }
      }
    }
  }

  if (
    node.object.type === 'MemberExpression' &&
    !node.object.computed &&
    node.object.object.type === 'Identifier' &&
    node.object.property.type === 'Identifier'
  ) {
    const containerName = node.object.object.name;
    const propKey = node.object.property.name;
    const ref = s.nsContainers.get(containerName)?.get(propKey);
    if (ref) {
      const internalImport = s.internal.get(ref.import.filePath);
      if (internalImport) {
        const memberName = getMemberName(node);
        if (memberName) {
          s.addNsMemberRefs(internalImport, ref.id, memberName);
          s.accessedNsContainers.add(`${containerName}.${propKey}`);
        }
      }
    }
  }
}

export function handleJSXMemberExpression(node: JSXMemberExpression, s: WalkState) {
  if (node.object.type === 'JSXIdentifier') {
    const localName = node.object.name;
    const memberName = node.property.type === 'JSXIdentifier' ? node.property.name : undefined;
    if (memberName) {
      const _import = s.localImportMap.get(localName);
      if (_import) {
        const internalImport = s.internal.get(_import.filePath);
        if (internalImport) {
          s.addNsMemberRefs(internalImport, localName, memberName);
        }
      }
    }
  }
}
