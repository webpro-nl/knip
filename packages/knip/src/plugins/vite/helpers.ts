import type { Program } from 'oxc-parser';
import {
  findImportedCalls,
  findProperty,
  getStringValues,
  resolveObjectArg,
  unwrapExpression,
} from '../../typescript/ast-helpers.ts';
import { getStringValue } from '../../typescript/ast-nodes.ts';
import { type Input, toAlias, toEntryPath } from '../../util/input.ts';
import { isInternal, join, toAbsolute } from '../../util/path.ts';
import { getDependenciesFromConfig } from '../babel/index.ts';
import { toProviderInput } from '../mdx/index.ts';

const babelPluginSources = ['@rolldown/plugin-babel', '@vitejs/plugin-react', 'vite-plugin-babel'];

const isBabelWrappingPlugin = (path: string) =>
  babelPluginSources.some(source => path === source || path.startsWith(`${source}/`));

export const getBabelInputs = (program: Program): Input[] => {
  const inputs: Input[] = [];
  for (const call of findImportedCalls(program, isBabelWrappingPlugin)) {
    const options = call.arguments?.[0];
    const plugins: string[] = [];
    const presets: string[] = [];
    for (const config of [options, findProperty(options, 'babel'), findProperty(options, 'babelConfig')]) {
      plugins.push(...getStringValues(findProperty(config, 'plugins')));
      presets.push(...getStringValues(findProperty(config, 'presets')));
    }
    inputs.push(...getDependenciesFromConfig({ plugins, presets }));
  }
  return inputs;
};

export const getMdxInputs = (program: Program, dir: string): Input[] => {
  const inputs: Input[] = [];
  for (const call of findImportedCalls(program, '@mdx-js/rollup')) {
    const provider = getStringValue(findProperty(call.arguments?.[0], 'providerImportSource'));
    if (provider && !isInternal(provider)) inputs.push(toProviderInput(provider, dir));
  }
  return inputs;
};

export const toRootAlias = (rootDir: string, publicDir?: string): Input =>
  toAlias('/*', publicDir ? [join(publicDir, '*'), './*'] : ['./*'], { dir: rootDir });

export const getIndexHtmlInputs = (rootDir: string, publicDir?: string): Input[] => [
  toEntryPath(join(rootDir, 'index.html'), { production: true }),
  toRootAlias(rootDir, publicDir),
];

export const getVitePluginDirs = (program: Program, specifiers: string[], key: string): string[] | undefined => {
  let dirs: string[] | undefined;
  for (const call of findImportedCalls(program, specifiers)) {
    const value = findProperty(call.arguments?.[0], key);
    if (!value) continue;
    const collected: string[] = [];
    const single = getStringValue(value);
    if (single !== undefined) collected.push(single);
    else if (value.type === 'ArrayExpression') {
      for (const element of value.elements ?? []) {
        const str = getStringValue(element);
        if (str !== undefined) collected.push(str);
        else if (element?.type === 'ObjectExpression') {
          const dir = getStringValue(findProperty(element, 'dir'));
          if (dir !== undefined) collected.push(dir);
        }
      }
    }
    if (collected.length > 0) dirs = collected;
  }
  return dirs;
};

export const getViteConfigObject = (program: Program) => {
  for (const node of program.body) {
    if (node.type !== 'ExportDefaultDeclaration') continue;
    const declaration = unwrapExpression(node.declaration);
    const arg = declaration.type === 'CallExpression' ? declaration.arguments[0] : declaration;
    return resolveObjectArg(arg && arg.type !== 'SpreadElement' ? unwrapExpression(arg) : undefined);
  }
};

export const getViteRoot = (program: Program, cwd: string): string =>
  toAbsolute(getStringValue(findProperty(getViteConfigObject(program), 'root')) ?? '.', cwd);
