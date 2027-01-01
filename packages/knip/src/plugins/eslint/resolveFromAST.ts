import type { Expression, ObjectExpression, Program, SpreadElement } from 'oxc-parser';
import { Visitor } from 'oxc-parser';
import { type ConfigInput, type Input, toModule, toDependency } from '../../util/input.ts';
import {
  findProperty,
  getPropertyKey,
  getStaticShapeValue,
  getStringValues,
  isImportedAs,
  type StaticShape,
  unwrapExpression,
} from '../../typescript/ast-helpers.ts';
import { getStringValue } from '../../typescript/ast-nodes.ts';
import { isInternal } from '../../util/path.ts';
import { getDependenciesFromConfig } from '../babel/index.ts';
import { type ImportSettingKind, getInputsDeprecated, importSettingKinds, toParser } from './helpers.ts';

const eslintrcShape: StaticShape = {
  extends: true,
  plugins: true,
  parser: true,
  overrides: { extends: true, plugins: true, parser: true },
};

const isParserObjectExpression = (node: ObjectExpression) => {
  for (const prop of node.properties) {
    if (prop.type === 'SpreadElement') return true;
    const key = getPropertyKey(prop);
    if (key === 'parse' || key === 'parseForESLint') return true;
  }
  return false;
};

const getInputsFromSettingsAST = (program: Program): (Input | ConfigInput)[] => {
  const inputs: (Input | ConfigInput)[] = [];
  const flatCompats = new Set<string>();

  const addResolver = (kind: ImportSettingKind, resolver: string | undefined) => {
    if (!resolver || resolver === 'node' || isInternal(resolver)) return;
    const dep = kind === 'resolver' ? `eslint-import-resolver-${resolver}` : resolver;
    inputs.push(toModule(dep, { optional: true }));
  };

  const addParser = (name: string | undefined) => {
    if (name) inputs.push(toParser(name));
  };

  const addResolvers = (kind: ImportSettingKind, node: Expression | SpreadElement | null) => {
    if (node?.type === 'ArrayExpression') {
      for (const element of node.elements) addResolvers(kind, element);
    } else if (node?.type === 'ObjectExpression') {
      if (kind === 'resolver' && findProperty(node, 'name') && findProperty(node, 'resolver')) return;
      for (const prop of node.properties) {
        if (prop.type === 'Property') addResolver(kind, getPropertyKey(prop));
      }
    } else {
      addResolver(kind, getStringValue(node));
    }
  };

  const visitor = new Visitor({
    VariableDeclarator(node) {
      const { id, init } = node;
      if (id.type !== 'Identifier' || !init || init.type !== 'NewExpression' || init.callee.type !== 'Identifier')
        return;
      if (isImportedAs(program, '@eslint/eslintrc', 'FlatCompat', init.callee.name)) flatCompats.add(id.name);
    },
    CallExpression(node) {
      const { callee } = node;
      if (callee.type !== 'MemberExpression' || callee.computed || callee.object.type !== 'Identifier') return;
      if (!flatCompats.has(callee.object.name)) return;
      const method = callee.property.name;
      if (method === 'extends' || method === 'plugins') {
        const specifiers: string[] = [];
        for (const arg of node.arguments) {
          const value = getStringValue(arg);
          if (value) specifiers.push(value);
        }
        for (const input of getInputsDeprecated({ [method]: specifiers })) inputs.push(input);
      } else if (method === 'config') {
        const config = getStaticShapeValue(node.arguments[0], eslintrcShape);
        if (config) for (const input of getInputsDeprecated(config)) inputs.push(input);
      }
    },
    ObjectExpression(node) {
      const settingsNode = findProperty(node, 'settings');
      if (settingsNode?.type === 'ObjectExpression') {
        for (const prop of settingsNode.properties ?? []) {
          if (prop.type !== 'Property') continue;
          const key = getPropertyKey(prop);
          const kind = key && importSettingKinds.get(key);
          if (kind) addResolvers(kind, prop.value);
        }
      }

      const babelOptions = findProperty(node, 'babelOptions');
      if (babelOptions?.type === 'ObjectExpression') {
        const plugins = [...getStringValues(findProperty(babelOptions, 'plugins'))];
        const presets = [...getStringValues(findProperty(babelOptions, 'presets'))];
        for (const input of getDependenciesFromConfig({ plugins, presets }, false)) inputs.push(input);
      }

      const parser = findProperty(findProperty(node, 'parserOptions'), 'parser');
      if (parser?.type === 'ObjectExpression') {
        if (isParserObjectExpression(parser)) return;
        for (const prop of parser.properties) if (prop.type === 'Property') addParser(getStringValue(prop.value));
      } else {
        addParser(getStringValue(parser));
      }
    },
  });
  visitor.visit(program);

  return inputs;
};

// eslintrc files are CommonJS objects, so a default-exported array or call is a flat config under any file name
export const isFlatConfigExport = (program: Program) => {
  for (const node of program.body) {
    if (node.type !== 'ExportDefaultDeclaration') continue;
    const { type } = unwrapExpression(node.declaration);
    return type === 'ArrayExpression' || type === 'CallExpression';
  }
  return false;
};

export const getInputsFromFlatConfigAST = (program: Program): (Input | ConfigInput)[] => [
  ...getInputsFromSettingsAST(program),
  toDependency('eslint-import-resolver-typescript', { optional: true }),
];
