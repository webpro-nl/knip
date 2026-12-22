import type { Expression, ObjectExpression, Program, SpreadElement } from 'oxc-parser';
import { Visitor } from 'oxc-parser';
import type { PluginOptions } from '../../types/config.ts';
import { type ConfigInput, type Input, toModule, toDependency } from '../../util/input.ts';
import {
  findProperty,
  getImportMap,
  getPropertyKey,
  getPropertyValues,
  getStringValues,
  unwrapExpression,
} from '../../typescript/ast-helpers.ts';
import { getStringValue } from '../../typescript/ast-nodes.ts';
import { isInternal } from '../../util/path.ts';
import { getDependenciesFromConfig } from '../babel/index.ts';
import { type ImportSettingKind, getInputsDeprecated, importSettingKinds, toParser } from './helpers.ts';

const isParserObjectExpression = (node: ObjectExpression) => {
  for (const prop of node.properties) {
    if (prop.type === 'SpreadElement') return true;
    const key = getPropertyKey(prop);
    if (key === 'parse' || key === 'parseForESLint') return true;
  }
  return false;
};

const getInputsFromSettingsAST = (program: Program): Input[] => {
  const inputs: Input[] = [];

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

const getInputsFromFlatCompatAST = (program: Program, options: PluginOptions): (Input | ConfigInput)[] => {
  const classNames = new Set<string>();
  for (const [name, path] of getImportMap(program)) if (path === '@eslint/eslintrc') classNames.add(name);
  if (classNames.size === 0) return [];

  const instances = new Set<string>();
  const config: { extends: string[]; plugins: string[] } = { extends: [], plugins: [] };

  const visitor = new Visitor({
    VariableDeclarator(node) {
      const init = node.init;
      if (node.id.type === 'Identifier' && init && init.type === 'NewExpression' && init.callee.type === 'Identifier') {
        if (classNames.has(init.callee.name)) instances.add(node.id.name);
      }
    },
    CallExpression(node) {
      const callee = node.callee;
      if (callee.type !== 'MemberExpression' || callee.object.type !== 'Identifier') return;
      if (!instances.has(callee.object.name) || callee.property.type !== 'Identifier') return;
      const method = callee.property.name;
      if (method === 'extends' || method === 'plugins') {
        for (const arg of node.arguments) {
          const value = getStringValue(arg);
          if (value) config[method].push(value);
        }
      } else if (method === 'config') {
        const arg = node.arguments[0];
        for (const value of getPropertyValues(arg, 'extends')) config.extends.push(value);
        for (const value of getPropertyValues(arg, 'plugins')) config.plugins.push(value);
      }
    },
  });
  visitor.visit(program);

  if (config.extends.length === 0 && config.plugins.length === 0) return [];
  return getInputsDeprecated(config, options);
};

export const getInputsFromFlatConfigAST = (program: Program, options: PluginOptions): (Input | ConfigInput)[] => [
  ...getInputsFromSettingsAST(program),
  ...getInputsFromFlatCompatAST(program, options),
  toDependency('eslint-import-resolver-typescript', { optional: true }),
];
