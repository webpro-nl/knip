import type { Argument, CallExpression, Expression, NewExpression, VariableDeclarator } from 'oxc-parser';
import { DEFAULT_EXTENSIONS, IMPORT_FLAGS, OPAQUE, SYMBOL_TYPE } from '../../constants.ts';
import { addValue } from '../../util/module-graph.ts';
import { isStartsLikePackageName } from '../../util/modules.ts';
import { extname, isInNodeModules } from '../../util/path.ts';
import {
  getCalleeName,
  getModuleDirPath,
  getSafeScriptFromArgs,
  getScriptFromArg,
  getStringValue,
  isImportMeta,
  isStringLiteral,
} from '../ast-nodes.ts';
import { isShadowedIn } from './shadow.ts';
import type { WalkState } from './walk.ts';

/**
 * Credits the class registered by a native custom-element call `<registry>.define('tag', Class)`. The
 * registry is the global `customElements`, a `<host>.customElements` (window/globalThis/self or a
 * shadow-root scoped registry), or a local alias / `new CustomElementRegistry()` instance. The class is
 * an Identifier, or `this` self-registered in a `static {}` block. Returns undefined when the registry or
 * class binding is locally shadowed.
 */
function getRegisteredCustomElement(node: CallExpression, s: WalkState): string | undefined {
  const callee = node.callee;
  if (callee.type !== 'MemberExpression' || callee.computed) return undefined;
  if (callee.property.type !== 'Identifier' || callee.property.name !== 'define') return undefined;

  const object = callee.object;
  let isRegistry: boolean;
  if (object.type === 'Identifier') {
    isRegistry =
      (object.name === 'customElements' || s.customElementRegistries.has(object.name)) &&
      !isShadowedIn(s, object.name, object.start);
  } else {
    isRegistry =
      object.type === 'MemberExpression' &&
      !object.computed &&
      object.property.type === 'Identifier' &&
      object.property.name === 'customElements';
  }
  if (!isRegistry) return undefined;

  const arg = node.arguments[1];
  if (arg?.type === 'Identifier') return isShadowedIn(s, arg.name, arg.start) ? undefined : arg.name;
  if (arg?.type === 'ThisExpression' && s.staticBlockDepth > 0)
    return s.classNameStack[s.classNameStack.length - 1] || undefined;
  return undefined;
}

/**
 * Tracks locals bound to a custom-element registry — `const r = customElements` (or
 * `<host>.customElements`) and `const r = new CustomElementRegistry()` — so a later
 * `r.define('tag', Class)` credits the class.
 */
export function trackCustomElementRegistry(node: VariableDeclarator, s: WalkState) {
  if (node.id.type !== 'Identifier' || !node.init) return;
  const init = node.init;
  if (
    (init.type === 'Identifier' && init.name === 'customElements' && !isShadowedIn(s, 'customElements', init.start)) ||
    (init.type === 'MemberExpression' &&
      !init.computed &&
      init.property.type === 'Identifier' &&
      init.property.name === 'customElements') ||
    (init.type === 'NewExpression' && init.callee.type === 'Identifier' && init.callee.name === 'CustomElementRegistry')
  ) {
    s.customElementRegistries.add(node.id.name);
  }
}

/**
 * Adds the JS/TS file that `join(__dirname, 'worker.js')` points at as an entry file.
 * Kept out of `handleCallExpression`: `s.addImport` is a closure per file, and a call to it that only a few files
 * reach binds the optimized code of its caller to one of them.
 */
function addModuleDirPath(node: CallExpression, s: WalkState): boolean {
  const path = getModuleDirPath(node, s);
  if (path === undefined || !DEFAULT_EXTENSIONS.has(extname(path)) || isInNodeModules(path)) return false;
  s.addImport(`./${path}`, undefined, undefined, undefined, node.start, IMPORT_FLAGS.ENTRY | IMPORT_FLAGS.OPTIONAL);
  return true;
}

const CHILD_PROCESS_FILE_METHODS = new Set(['spawn', 'spawnSync', 'execFile', 'execFileSync']);
const CHILD_PROCESS_COMMAND_METHODS = new Set(['exec', 'execSync']);

function getChildProcessMethod(node: CallExpression, s: WalkState): string | undefined {
  const callee = node.callee;
  if (callee.type === 'Identifier') return s.childProcessMethods.get(callee.name);
  if (
    callee.type === 'MemberExpression' &&
    !callee.computed &&
    callee.object.type === 'Identifier' &&
    callee.property.type === 'Identifier' &&
    s.childProcessNamespaces.has(callee.object.name)
  )
    return callee.property.name;
  return undefined;
}

const isImportMetaUrl = (node: Argument | undefined) => isImportMeta(node, 'url');

function getNodeModuleMethod({ callee }: CallExpression): string | undefined {
  if (callee.type === 'Identifier') return callee.name;
  if (
    callee.type === 'MemberExpression' &&
    !callee.computed &&
    callee.object.type === 'Identifier' &&
    callee.object.name === 'module' &&
    callee.property.type === 'Identifier'
  )
    return callee.property.name;
  return undefined;
}

function isInlineRequire(callee: Expression): boolean {
  const isResolve = callee.type === 'MemberExpression' && !callee.computed && callee.property.name === 'resolve';
  const call = isResolve ? callee.object : callee;
  return (
    call.type === 'CallExpression' &&
    getNodeModuleMethod(call) === 'createRequire' &&
    isImportMetaUrl(call.arguments[0])
  );
}

const isServiceWorkerRegister = (callee: Expression) =>
  callee.type === 'MemberExpression' &&
  !callee.computed &&
  callee.property.name === 'register' &&
  callee.object.type === 'MemberExpression' &&
  !callee.object.computed &&
  callee.object.property.name === 'serviceWorker';

export function handleCallExpression(node: CallExpression, s: WalkState) {
  if (node.arguments.length >= 2) {
    const registered = getRegisteredCustomElement(node, s);
    if (registered) {
      s.registeredCustomElements.add(registered);
      return;
    }

    const name = getCalleeName(node.callee);
    if ((name === 'join' || name === 'resolve') && addModuleDirPath(node, s)) return;
  }

  if (
    node.callee.type === 'Identifier' &&
    node.callee.name === 'require' &&
    node.arguments.length === 1 &&
    isStringLiteral(node.arguments[0])
  ) {
    const specifier = getStringValue(node.arguments[0])!;
    const reqTags = s.currentVarDeclStart >= 0 ? s.getJSDocTags(s.currentVarDeclStart) : undefined;
    const isHandled = s.handledImportExpressions.has(node.start);
    s.addImport(
      specifier,
      isHandled ? 'default' : undefined,
      undefined,
      undefined,
      node.arguments[0].start,
      isHandled ? IMPORT_FLAGS.NONE : IMPORT_FLAGS.OPAQUE,
      undefined,
      reqTags
    );
    return;
  }

  if (
    node.callee.type === 'MemberExpression' &&
    node.callee.object.type === 'Identifier' &&
    node.callee.object.name === 'require' &&
    !node.callee.computed &&
    node.callee.property.name === 'resolve' &&
    node.arguments.length >= 1 &&
    isStringLiteral(node.arguments[0])
  ) {
    const specifier = getStringValue(node.arguments[0])!;
    s.addImport(specifier, undefined, undefined, undefined, node.arguments[0].start, IMPORT_FLAGS.ENTRY);
    return;
  }

  if (
    node.callee.type === 'MemberExpression' &&
    node.callee.object.type === 'MetaProperty' &&
    !node.callee.computed &&
    node.callee.property.name === 'resolve' &&
    node.arguments.length >= 1 &&
    isStringLiteral(node.arguments[0])
  ) {
    const specifier = getStringValue(node.arguments[0])!;
    s.addImport(specifier, undefined, undefined, undefined, node.arguments[0].start, IMPORT_FLAGS.ENTRY);
    return;
  }

  if (isServiceWorkerRegister(node.callee) && isStringLiteral(node.arguments[0])) {
    const specifier = getStringValue(node.arguments[0])!.replace(/\?.*/, '');
    if (specifier.startsWith('/'))
      s.addImport(
        specifier,
        undefined,
        undefined,
        undefined,
        node.arguments[0].start,
        IMPORT_FLAGS.ENTRY | IMPORT_FLAGS.OPTIONAL
      );
  }

  if (s.hasNodeModuleImport && node.arguments.length >= 1 && isStringLiteral(node.arguments[0])) {
    const nodeModuleMethod = getNodeModuleMethod(node);
    const specifier = getStringValue(node.arguments[0])!;
    if (
      (nodeModuleMethod === 'register' &&
        specifier &&
        (!specifier.startsWith('.') || isImportMetaUrl(node.arguments[1]))) ||
      (nodeModuleMethod === 'findPackageJSON' && isStartsLikePackageName(specifier) && !URL.canParse(specifier)) ||
      isInlineRequire(node.callee)
    ) {
      s.addImport(specifier, undefined, undefined, undefined, node.arguments[0].start, IMPORT_FLAGS.ENTRY);
      return;
    }
  }

  if (s.hasChildProcessImport && node.arguments.length >= 1) {
    const method = getChildProcessMethod(node, s);
    if (method) {
      const arg = node.arguments[0];
      if (CHILD_PROCESS_COMMAND_METHODS.has(method)) {
        const command = getScriptFromArg(arg);
        if (command) s.scripts.add(command);
        return;
      }
      if (CHILD_PROCESS_FILE_METHODS.has(method)) {
        const script = getSafeScriptFromArgs(arg, node.arguments[1]);
        if (script) {
          s.scripts.add(script);
          return;
        }
      }
    }
  }

  if (
    node.callee.type === 'MemberExpression' &&
    !node.callee.computed &&
    node.callee.object.type === 'Identifier' &&
    node.callee.object.name === 'Object' &&
    node.callee.property.type === 'Identifier' &&
    (node.callee.property.name === 'keys' ||
      node.callee.property.name === 'values' ||
      node.callee.property.name === 'entries' ||
      node.callee.property.name === 'getOwnPropertyNames')
  ) {
    for (const arg of node.arguments) {
      if (arg.type === 'Identifier') {
        const _import = s.localImportMap.get(arg.name);
        if (_import) {
          const internalImport = s.internal.get(_import.filePath);
          if (internalImport) {
            if (_import.isNamespace) addValue((internalImport.import ??= new Map()), OPAQUE, s.importerPaths);
            else {
              (internalImport.refs ??= new Set()).add(arg.name);
              (internalImport.enumerated ??= new Set()).add(_import.importedName);
            }
          }
        } else if (!isShadowedIn(s, arg.name, arg.start)) {
          s.memberRefsInFile.push(arg.name, OPAQUE);
        }
      }
    }
    return;
  }

  const markArgument = (name: string, pos: number) => {
    const _import = s.localImportMap.get(name);
    if (_import) {
      const internalImport = s.internal.get(_import.filePath);
      if (!internalImport) return;
      if (_import.isNamespace && !_import.isDynamicImport) (internalImport.refs ??= new Set()).add(name);
      else if (!isShadowedIn(s, name, pos)) {
        if (_import.isNamespace) addValue((internalImport.import ??= new Map()), OPAQUE, s.importerPaths);
        else (internalImport.enumerated ??= new Set()).add(`${_import.importedName}.${OPAQUE}`);
      }
    } else if (s.exports.get(name)?.type === SYMBOL_TYPE.ENUM && !isShadowedIn(s, name, pos)) {
      s.memberRefsInFile.push(name, OPAQUE);
    }
  };
  for (const arg of node.arguments) {
    if (arg.type === 'Identifier') markArgument(arg.name, arg.start);
    else if (arg.type === 'ArrowFunctionExpression' && arg.expression) {
      const body = arg.body.type === 'AwaitExpression' ? arg.body.argument : arg.body;
      if (body.type === 'ImportExpression' && isStringLiteral(body.source)) {
        s.handledImportExpressions.add(body.start);
        const specifier = getStringValue(body.source)!;
        s.addImport(
          specifier,
          undefined,
          undefined,
          undefined,
          body.source.start,
          IMPORT_FLAGS.DYNAMIC | IMPORT_FLAGS.LOADER
        );
      }
    } else if (arg.type === 'ArrayExpression') {
      for (const el of arg.elements ?? []) {
        if (el?.type === 'Identifier') markArgument(el.name, el.start);
      }
    }
  }
}

export function handleNewExpression(node: NewExpression, s: WalkState) {
  if (
    node.callee.type === 'Identifier' &&
    node.callee.name === 'URL' &&
    node.arguments.length >= 2 &&
    isStringLiteral(node.arguments[0]) &&
    node.arguments[1].type === 'MemberExpression' &&
    !node.arguments[1].computed &&
    node.arguments[1].object.type === 'MetaProperty' &&
    node.arguments[1].property.name === 'url'
  ) {
    const specifier = getStringValue(node.arguments[0]);
    if (specifier)
      s.addImport(
        specifier,
        undefined,
        undefined,
        undefined,
        node.arguments[0].start,
        IMPORT_FLAGS.ENTRY | IMPORT_FLAGS.OPTIONAL,
        undefined,
        s.getJSDocTags(node.start)
      );
  }
}
