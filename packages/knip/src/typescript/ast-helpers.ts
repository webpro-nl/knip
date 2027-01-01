import type { CallExpression, Node, ParseResult, Program } from 'oxc-parser';
import { Visitor } from 'oxc-parser';
import stripJsonComments from 'strip-json-comments';
import { extname, isInternal, join } from '../util/path.ts';
import { _parseFile, getPathFromDirnameArgs, getStringValue } from './ast-nodes.ts';

export const getPropertyKey = (prop: any): string | undefined =>
  prop?.key?.type === 'Identifier' ? prop.key.name : getStringValue(prop?.key);

export const getImportMap = (program: Program) => {
  const importMap = new Map<string, string>();
  for (const node of (program as any).body ?? []) {
    if (node.type === 'ImportDeclaration') {
      const importPath = getStringValue(node.source);
      if (!importPath) continue;
      for (const spec of node.specifiers ?? []) {
        if (spec.type === 'ImportDefaultSpecifier' && spec.local?.name) {
          importMap.set(spec.local.name, importPath);
        } else if (spec.type === 'ImportSpecifier' && spec.local?.name) {
          importMap.set(spec.local.name, importPath);
        }
      }
    }
    if (node.type === 'VariableDeclaration') {
      for (const decl of node.declarations ?? []) {
        if (
          decl.init?.type === 'CallExpression' &&
          decl.init.callee?.type === 'Identifier' &&
          decl.init.callee.name === 'require' &&
          decl.id?.type === 'Identifier'
        ) {
          const source = getStringValue(decl.init.arguments?.[0]);
          if (source != null) importMap.set(decl.id.name, source);
        }
      }
    }
  }
  return importMap;
};

const getDirnamePath = (node: any, dir: string) => {
  if (node?.type !== 'CallExpression') return;
  const { callee } = node;
  const name = callee.type === 'MemberExpression' ? callee.property.name : callee.name;
  if (name !== 'resolve' && name !== 'join') return;
  const path = getPathFromDirnameArgs(node.arguments);
  if (path !== undefined) return join(dir, path);
};

const addStringValue = (values: Set<string>, node: any, dir?: string) => {
  const value = getStringValue(node) ?? (dir && getDirnamePath(node, dir));
  if (value != null) values.add(value);
};

/** With `dir`, the directory of the file, `path.resolve(__dirname, 'src/a.ts')` is a value too, as an absolute path */
export const getPropertyValues = (node: any, propertyName: string, dir?: string) => {
  const values = new Set<string>();
  if (node?.type !== 'ObjectExpression') return values;
  for (const prop of node.properties ?? []) {
    if (prop.type !== 'Property') continue;
    if (getPropertyKey(prop) !== propertyName) continue;
    const init = prop.value;
    if (init?.type === 'ArrayExpression') {
      for (const el of init.elements ?? []) addStringValue(values, el, dir);
    } else if (init?.type === 'ObjectExpression') {
      for (const p of init.properties ?? []) {
        if (p.type === 'Property') addStringValue(values, p.value, dir);
      }
    } else {
      addStringValue(values, init, dir);
    }
  }
  return values;
};

/** Collect all values of a named property from any ObjectExpression in the program */
export const collectPropertyValues = (program: Program, propertyName: string, dir?: string): Set<string> => {
  const values = new Set<string>();
  const visitor = new Visitor({
    ObjectExpression(node) {
      for (const v of getPropertyValues(node, propertyName, dir)) values.add(v);
    },
  });
  visitor.visit(program);
  return values;
};

const firstValue = (values: Iterable<string>): string | undefined => {
  for (const value of values) return value;
};

/** First value of a named property in an ObjectExpression */
export const getFirstPropertyValue = (node: any, propertyName: string) =>
  firstValue(getPropertyValues(node, propertyName));

/** First value of a named property from any ObjectExpression in the program */
export const collectFirstPropertyValue = (program: Program, propertyName: string) =>
  firstValue(collectPropertyValues(program, propertyName));

export function unwrapExpression(node: Node): Node;
export function unwrapExpression(node: Node | null | undefined): Node | null | undefined;
export function unwrapExpression(node: Node | null | undefined): Node | null | undefined {
  while (
    node &&
    (node.type === 'ParenthesizedExpression' ||
      node.type === 'TSAsExpression' ||
      node.type === 'TSSatisfiesExpression' ||
      node.type === 'TSNonNullExpression' ||
      node.type === 'TSTypeAssertion')
  ) {
    node = node.expression;
  }
  return node;
}

/**
 * Resolve a `defineConfig`-style argument to its ObjectExpression. Handles:
 * object form `defineConfig({...})`, implicit-return arrow `defineConfig(() => ({...}))`,
 * and `defineConfig(() => { return {...}; })` (single inline return). Unwraps
 * parentheses and TypeScript assertions at every step.
 */
export const resolveObjectArg = (arg: any): any | undefined => {
  const node = unwrapExpression(arg);
  if (!node) return;
  if (node.type === 'ObjectExpression') return node;
  if (node.type !== 'ArrowFunctionExpression' && node.type !== 'FunctionExpression') return;
  const body = unwrapExpression(node.body);
  if (body?.type === 'ObjectExpression') return body;
  if (body?.type !== 'BlockStatement') return;
  for (const stmt of body.body ?? []) {
    if (stmt.type === 'ReturnStatement') {
      const ret = unwrapExpression(stmt.argument);
      if (ret?.type === 'ObjectExpression') return ret;
    }
  }
};

type ModuleMatch = string | string[] | ((path: string) => boolean);

/** Find all CallExpressions whose callee is a binding imported from the given module(s) */
export const findImportedCalls = (program: Program, module: ModuleMatch): CallExpression[] => {
  const isMatch =
    typeof module === 'function'
      ? module
      : Array.isArray(module)
        ? (path: string) => module.includes(path)
        : (path: string) => path === module;
  const names = new Set<string>();
  for (const [name, path] of getImportMap(program)) if (isMatch(path)) names.add(name);
  const calls: CallExpression[] = [];
  if (names.size === 0) return calls;
  const visitor = new Visitor({
    CallExpression(node) {
      if (node.callee?.type === 'Identifier' && names.has(node.callee.name)) calls.push(node);
    },
  });
  visitor.visit(program);
  return calls;
};

/** Find the first ObjectExpression argument of a call to a binding imported from the given module(s) */
export const findImportedCallArg = (program: Program, module: ModuleMatch): any | undefined => {
  for (const call of findImportedCalls(program, module)) {
    const arg = resolveObjectArg(call.arguments?.[0]);
    if (arg) return arg;
  }
};

/** Find the first ObjectExpression argument of a named function call */
export const findCallArg = (program: Program, fnName: string): any | undefined => {
  let result: any;
  const visitor = new Visitor({
    CallExpression(node) {
      if (result) return;
      if (node.callee?.type === 'Identifier' && node.callee.name === fnName) {
        const obj = resolveObjectArg(node.arguments?.[0]);
        if (obj) result = obj;
      }
    },
  });
  visitor.visit(program);
  return result;
};

/** Find a named property in an ObjectExpression, returns the value node */
export const findProperty = (node: any, name: string): any | undefined => {
  if (node?.type !== 'ObjectExpression') return;
  for (const prop of node.properties ?? []) {
    if (prop.type === 'Property' && getPropertyKey(prop) === name) return prop.value;
  }
};

/** Extract string values from an array expression, including [string, ...] tuples */
export const getStringValues = (node: any): Set<string> => {
  const values = new Set<string>();
  if (node?.type !== 'ArrayExpression') return values;
  for (const el of node.elements ?? []) {
    if (el?.type === 'ArrayExpression') addStringValue(values, el.elements?.[0]);
    else addStringValue(values, el);
  }
  return values;
};

export type StaticShape = true | [StaticShape] | { [name: string]: StaticShape };

const NOT_STATIC = Symbol('not static');

const getStaticProperty = (object: any, name: string) => {
  let hasPrototype = false;
  for (let i = object.properties.length - 1; i >= 0; i--) {
    const prop = object.properties[i];
    if (prop.type === 'SpreadElement' || prop.computed) return NOT_STATIC;
    const key = getPropertyKey(prop);
    if (key === name) return prop.value;
    if (key === '__proto__') hasPrototype = true;
  }
  if (hasPrototype) return NOT_STATIC;
};

const getStaticValue = (expression: any, shape: StaticShape): any => {
  const node = unwrapExpression(expression);
  if (Array.isArray(shape)) {
    const branches = node?.type === 'ConditionalExpression' ? [node.consequent, node.alternate] : [node];
    const values = [];
    for (const branch of branches) {
      if (branch?.type === 'Identifier' && branch.name === 'undefined') continue;
      const value = getStaticValue(branch, shape[0]);
      if (value === NOT_STATIC) return NOT_STATIC;
      values.push(value);
    }
    return values.flat();
  }
  if (node?.type === 'ArrayExpression') {
    const values = [];
    for (const element of node.elements) {
      const value = getStaticValue(element, shape);
      if (value === NOT_STATIC) return NOT_STATIC;
      values.push(value);
    }
    return values;
  }
  if (node?.type === 'ObjectExpression' && shape !== true) {
    const values: Record<string, unknown> = {};
    for (const name in shape) {
      const prop = getStaticProperty(node, name);
      if (prop === NOT_STATIC) return NOT_STATIC;
      if (prop === undefined) continue;
      const value = getStaticValue(prop, shape[name]);
      if (value === NOT_STATIC) return NOT_STATIC;
      values[name] = value;
    }
    return values;
  }
  if (node?.type === 'Literal' && typeof node.value === 'boolean') return node.value;
  return getStringValue(node) ?? NOT_STATIC;
};

const isRequireCall = (node: any, module: string) =>
  node?.type === 'CallExpression' &&
  node.callee.type === 'Identifier' &&
  node.callee.name === 'require' &&
  getStringValue(node.arguments[0]) === module;

/** The value of a literal expression, holding only the properties in `shape`; `undefined` if any part isn't static */
export const getStaticShapeValue = (expression: any, shape: StaticShape) => {
  const value = getStaticValue(expression, shape);
  if (value !== NOT_STATIC) return value;
};

export const isImportedAs = (program: Program, module: string, name: string, localName: string) => {
  for (const node of program.body) {
    if (node.type === 'ImportDeclaration') {
      if (node.source.value !== module || node.importKind === 'type') continue;
      for (const spec of node.specifiers) {
        if (spec.type !== 'ImportSpecifier' || spec.importKind === 'type' || spec.local.name !== localName) continue;
        return (spec.imported.type === 'Identifier' ? spec.imported.name : spec.imported.value) === name;
      }
    } else if (node.type === 'VariableDeclaration' && node.kind === 'const') {
      for (const declaration of node.declarations) {
        if (declaration.id.type !== 'ObjectPattern' || !isRequireCall(declaration.init, module)) continue;
        for (const prop of declaration.id.properties) {
          if (prop.type !== 'Property' || prop.value.type !== 'Identifier' || prop.value.name !== localName) continue;
          return !prop.computed && getPropertyKey(prop) === name;
        }
      }
    }
  }
  return false;
};

const isModuleExports = (node: any) =>
  node.type === 'MemberExpression' &&
  !node.computed &&
  node.object.name === 'module' &&
  node.property.name === 'exports';

/**
 * The config a file exports, read from literals: an object or array, directly or passed to the tool's `helper`, if any.
 * Holds only the properties in `shape`; a `true` property is a string, a boolean or an array of those.
 * A `[shape]` property is always an array; for a conditional, it holds the values of both branches.
 * Returns `undefined` for any other config, so the caller loads the file instead.
 */
export const getStaticConfig = (program: Program, shape: StaticShape, helper?: { module: string; name: string }) => {
  let node: any;
  for (const statement of program.body) {
    if (statement.type === 'ExportDefaultDeclaration') node = statement.declaration;
  }
  // Code after `module.exports = …` could still change the export, so only the last statement counts
  const last = program.body[program.body.length - 1];
  if (last?.type === 'ExpressionStatement') {
    const { expression } = last;
    if (expression.type === 'AssignmentExpression' && expression.operator === '=' && isModuleExports(expression.left)) {
      if (node) return;
      node = expression.right;
    }
  }
  node = unwrapExpression(node);
  if (node?.type === 'CallExpression') {
    const { callee } = node;
    if (!helper || callee.type !== 'Identifier' || !isImportedAs(program, helper.module, helper.name, callee.name))
      return;
    node = unwrapExpression(node.arguments[0]);
  }
  if (node?.type !== 'ObjectExpression' && node?.type !== 'ArrayExpression') return;
  const config = getStaticValue(node, shape);
  if (config !== NOT_STATIC) return config;
};

export const isExternalReExportsOnly = (result: ParseResult): boolean => {
  const mod = result.module;
  if (mod.staticExports.length === 0) return false;
  for (const se of mod.staticExports) {
    for (const entry of se.entries) {
      if (!entry.moduleRequest) return false;
      if (isInternal(entry.moduleRequest.value)) return false;
    }
  }
  if (mod.staticImports.length > 0) return false;
  return true;
};

/** Check if a specific named import exists from a module */
export const hasImportSpecifier = (program: Program, modulePath: string, specifierName: string): boolean => {
  for (const node of (program as any).body ?? []) {
    if (node.type !== 'ImportDeclaration' || getStringValue(node.source) !== modulePath) continue;
    for (const spec of node.specifiers ?? []) {
      if (spec.type === 'ImportSpecifier') {
        const imported = spec.imported?.name ?? spec.local?.name;
        if (imported === specifierName) return true;
      }
    }
  }
  return false;
};

export const addNamedImportLocals = (
  names: Set<string>,
  program: Program,
  modulePath: string,
  importedNames: string[]
) => {
  for (const node of program.body) {
    if (node.type !== 'ImportDeclaration' || getStringValue(node.source) !== modulePath) continue;
    for (const spec of node.specifiers) {
      if (
        spec.type === 'ImportSpecifier' &&
        spec.imported.type === 'Identifier' &&
        importedNames.includes(spec.imported.name)
      )
        names.add(spec.local.name);
    }
  }
};

const collectJsonStringLiterals = (obj: unknown, literals: Set<string>) => {
  if (typeof obj === 'string') {
    literals.add(obj);
  } else if (Array.isArray(obj)) {
    for (const item of obj) collectJsonStringLiterals(item, literals);
  } else if (obj && typeof obj === 'object') {
    for (const val of Object.values(obj)) collectJsonStringLiterals(val, literals);
  }
};

export const collectStringLiterals = (sourceText: string, filePath: string): Set<string> => {
  const literals = new Set<string>();
  try {
    const ext = extname(filePath);
    if (ext === '.json' || ext === '.jsonc' || ext === '.json5') {
      collectJsonStringLiterals(JSON.parse(stripJsonComments(sourceText, { trailingCommas: true })), literals);
      return literals;
    }
    const result = _parseFile(filePath, sourceText);
    const visitor = new Visitor({
      Literal(node: any) {
        if (typeof node.value === 'string') literals.add(node.value);
      },
    });
    visitor.visit(result.program);
  } catch {}
  return literals;
};
