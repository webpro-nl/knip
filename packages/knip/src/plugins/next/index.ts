import {
  type AssignmentTarget,
  type ExportDefaultDeclarationKind,
  type Expression,
  type Program,
  type SpreadElement,
  Visitor,
} from 'oxc-parser';
import type { Args } from '../../types/args.ts';
import type { Plugin, Resolve, ResolveConfig, ResolveFromAST } from '../../types/config.ts';
import { findProperty, getPropertyValues, resolveObjectArg } from '../../typescript/ast-helpers.ts';
import { getStringValue } from '../../typescript/ast-nodes.ts';
import { findFileWithExtensions, isDirectory } from '../../util/fs.ts';
import { toConfig, toModule, toEntryPath, toEntry } from '../../util/input.ts';
import { getPackageNameFromModuleSpecifier } from '../../util/modules.ts';
import { dirname, isInNodeModules, isSameOrAncestor, join, toAbsolute } from '../../util/path.ts';
import { isObject } from '../../util/validation.ts';
import type { NextConfigModule } from './types.ts';

// https://nextjs.org/docs/getting-started/project-structure
// https://github.com/vercel/next.js/blob/v16.2.6/crates/next-core/src/next_import_map.rs#L1048-L1063

const title = 'Next.js';

const enablers = ['next'];

const configExtensions = ['.js', '.ts', '.cjs', '.mjs', '.mts'];

const config = [`next.config.{${configExtensions.map(ext => ext.slice(1)).join(',')}}`];

const defaultPageExtensions = ['{js,jsx,ts,tsx}'];

const productionEntryFilePatterns = [
  'app/{,[(]*[)]/}{manifest,robots}.{js,ts}',
  'app/**/sitemap.{js,ts}',
  'app/**/{icon,apple-icon,opengraph-image,twitter-image}.{js,jsx,ts,tsx}',
];

const rootOrSrc = '{,src/}';

// Next.js resolves the pages and app directories independently: the root dir wins, src/ is used when it's absent
// (up to v15 the two can live in different locations, e.g. root pages/ with src/app; v16 requires the same parent)
// https://nextjs.org/docs/app/api-reference/file-conventions/src-folder
const getRouterDirPrefix = (cwd: string | undefined, name: 'pages' | 'app') => {
  if (!cwd) return rootOrSrc;
  if (isDirectory(cwd, name)) return '';
  if (isDirectory(cwd, `src/${name}`)) return 'src/';
  return rootOrSrc;
};

const getEntryFilePatterns = (pageExtensions = defaultPageExtensions, cwd?: string) => {
  const ext = pageExtensions.length === 1 ? pageExtensions[0] : `{${pageExtensions.join(',')}}`;
  const appDirPrefix = getRouterDirPrefix(cwd, 'app');
  const pagesDirPrefix = getRouterDirPrefix(cwd, 'pages');
  return [
    ...productionEntryFilePatterns.map(pattern => `${appDirPrefix}${pattern}`),
    `${rootOrSrc}{instrumentation,instrumentation-client,middleware,proxy}.${ext}`,
    `${appDirPrefix}app/global-{error,not-found}.${ext}`,
    `${appDirPrefix}app/**/{default,error,forbidden,loading,not-found,unauthorized}.${ext}`,
    `${appDirPrefix}app/**/{layout,page,route,template}.${ext}`,
    `${pagesDirPrefix}pages/**/*.${ext}`,
  ];
};

const production = getEntryFilePatterns();

const getInputs = (
  pageExtensions: string[],
  loaders: Iterable<string>,
  aliasTargets: Map<string, boolean>,
  files: Iterable<string>,
  configFileDir: string
) => {
  const extensions = pageExtensions.length > 0 ? pageExtensions : defaultPageExtensions;
  const patterns = [...getEntryFilePatterns(extensions, configFileDir), 'next-env.d.ts'];
  const inputs = patterns.map(id => toEntry(join(configFileDir, id), { production: true }));
  for (const loader of loaders) inputs.push(toModule(loader));
  for (const [target, optional] of aliasTargets) {
    if (target.startsWith('@vercel/turbopack-next/')) continue;
    if (target.includes('*') && !getPackageNameFromModuleSpecifier(target)) continue;
    inputs.push(toModule(target, { dir: configFileDir, production: true, optional }));
  }
  for (const file of files) inputs.push(toEntryPath(toAbsolute(file, configFileDir), { production: true }));
  return inputs;
};

// Absolute paths come from `require.resolve()` in the config, which core credits to the module that resolved them
const addSpecifier = (specifiers: Set<string>, value: unknown) => {
  if (typeof value === 'string' && !isInNodeModules(value)) specifiers.add(value);
};

const collectLoaderValues = (value: unknown, loaders: Set<string>) => {
  if (Array.isArray(value)) for (const item of value) collectLoaderValues(item, loaders);
  else if (isObject(value)) {
    addSpecifier(loaders, value.loader);
    collectLoaderValues(value.loaders, loaders);
  } else addSpecifier(loaders, value);
};

const addAliasTarget = (targets: Map<string, boolean>, value: unknown, isFallback: boolean) => {
  if (typeof value === 'string' && !isInNodeModules(value)) targets.set(value, isFallback);
};

const collectAliasTargetValues = (value: unknown, targets: Map<string, boolean>, isFallback = false) => {
  if (Array.isArray(value)) for (const item of value) collectAliasTargetValues(item, targets, true);
  else if (isObject(value)) collectAliasTargetValues(value.browser, targets);
  else addAliasTarget(targets, value, isFallback);
};

const resolveConfig: ResolveConfig<NextConfigModule> = async (localConfig, { configFileDir }) => {
  const config =
    typeof localConfig === 'function'
      ? await localConfig('phase-production-build', { defaultConfig: {} })
      : localConfig;
  const pageExtensions = Array.isArray(config?.pageExtensions)
    ? config.pageExtensions.filter(extension => typeof extension === 'string')
    : [];
  const loaders = new Set<string>();
  for (const rule of Object.values(config?.turbopack?.rules ?? {})) collectLoaderValues(rule, loaders);
  const aliasTargets = new Map<string, boolean>();
  for (const target of Object.values(config?.turbopack?.resolveAlias ?? {}))
    collectAliasTargetValues(target, aliasTargets);
  const files = new Set<string>();
  addSpecifier(files, config?.images?.loaderFile);
  addSpecifier(files, config?.cacheHandler);
  for (const handler of Object.values(config?.cacheHandlers ?? {})) addSpecifier(files, handler);
  return getInputs(pageExtensions, loaders, aliasTargets, files, configFileDir);
};

const isModuleExports = (node: AssignmentTarget) =>
  node.type === 'MemberExpression' &&
  node.object.type === 'Identifier' &&
  node.object.name === 'module' &&
  node.property.type === 'Identifier' &&
  node.property.name === 'exports';

const getConfigObject = (program: Program) => {
  const declarations = new Map<string, Expression>();
  let node: ExportDefaultDeclarationKind | SpreadElement | undefined;
  for (const statement of program.body) {
    if (statement.type === 'VariableDeclaration') {
      for (const declaration of statement.declarations) {
        if (declaration.id.type === 'Identifier' && declaration.init)
          declarations.set(declaration.id.name, declaration.init);
      }
    } else if (statement.type === 'ExportDefaultDeclaration') {
      node = statement.declaration;
    } else if (
      statement.type === 'ExpressionStatement' &&
      statement.expression.type === 'AssignmentExpression' &&
      isModuleExports(statement.expression.left)
    ) {
      node = statement.expression.right;
    }
  }
  while (node) {
    if (
      node.type === 'TSSatisfiesExpression' ||
      node.type === 'TSAsExpression' ||
      node.type === 'ParenthesizedExpression'
    )
      node = node.expression;
    else if (node.type === 'CallExpression') node = node.arguments[0];
    else if (node.type === 'Identifier') {
      const init = declarations.get(node.name);
      declarations.delete(node.name);
      node = init;
    } else return resolveObjectArg(node);
  }
};

const resolveFromAST: ResolveFromAST = (program, { configFileDir }) => {
  const pageExtensions = new Set<string>();
  const loaders = new Set<string>();
  const aliasTargets = new Map<string, boolean>();
  const files = new Set<string>();
  const config = getConfigObject(program);
  addSpecifier(files, getStringValue(findProperty(findProperty(config, 'images'), 'loaderFile')));
  addSpecifier(files, getStringValue(findProperty(config, 'cacheHandler')));
  for (const handler of getPropertyValues(config, 'cacheHandlers')) addSpecifier(files, handler);
  const collectAliasTargets = (node: Expression | SpreadElement | null, isFallback = false) => {
    const target = getStringValue(node);
    if (target) addAliasTarget(aliasTargets, target, isFallback);
    else if (node?.type === 'ArrayExpression') {
      for (const element of node.elements) collectAliasTargets(element, true);
    } else if (node?.type === 'ObjectExpression') {
      collectAliasTargets(findProperty(node, 'browser'));
    }
  };
  const collectTurbopackAliases = (node: Expression | SpreadElement | null) => {
    const aliases = findProperty(node, 'resolveAlias');
    if (aliases?.type !== 'ObjectExpression') return;
    for (const alias of aliases.properties) {
      if (alias.type === 'Property') collectAliasTargets(alias.value);
    }
  };
  const collectLoaders = (node: Expression | SpreadElement | null) => {
    if (node?.type === 'ArrayExpression') {
      for (const element of node.elements) collectLoaders(element);
    } else {
      const loader = getStringValue(node) ?? getStringValue(findProperty(node, 'loader'));
      if (loader) loaders.add(loader);
      const nested = findProperty(node, 'loaders');
      if (nested?.type === 'ArrayExpression') collectLoaders(nested);
    }
  };

  const visitor = new Visitor({
    ObjectExpression(node) {
      for (const extension of getPropertyValues(node, 'pageExtensions')) pageExtensions.add(extension);
      const turbopack = findProperty(node, 'turbopack');
      if (turbopack?.type === 'ConditionalExpression') {
        collectTurbopackAliases(turbopack.consequent);
        collectTurbopackAliases(turbopack.alternate);
      } else {
        collectTurbopackAliases(turbopack);
      }
      const rules = findProperty(turbopack, 'rules');
      if (rules?.type !== 'ObjectExpression') return;
      for (const rule of rules.properties) {
        if (rule.type === 'Property') collectLoaders(rule.value);
      }
    },
  });
  visitor.visit(program);

  return getInputs([...pageExtensions], loaders, aliasTargets, files, configFileDir);
};

const commands = new Set(['dev', 'build', 'start']);

const getProjectDir = ([command, dir]: string[]) =>
  commands.has(command) && typeof dir === 'string' ? dir : undefined;

const useDefaultEntries = (dir: string, rootCwd: string) => {
  for (let base = dir; isSameOrAncestor(rootCwd, base); base = dirname(base)) {
    if (findFileWithExtensions(join(base, 'next.config'), configExtensions)) return false;
    if (base === rootCwd) return true;
  }
  return false;
};

const resolve: Resolve = ({ configArgs, config, cwd, rootCwd }) => {
  if (!configArgs || config.entry) return [];
  const dirs = new Set<string>();
  for (const command of configArgs) {
    const dir = getProjectDir(command.args._);
    if (dir) dirs.add(toAbsolute(dir, command.cwd));
  }
  const inputs = [];
  for (const dir of dirs) {
    if (dir === cwd || !isDirectory(dir) || !useDefaultEntries(dir, rootCwd)) continue;
    for (const id of getEntryFilePatterns(undefined, dir)) inputs.push(toEntry(id, { dir, production: true }));
    inputs.push(toEntry(`!${rootOrSrc}app/**/_*/**`, { dir, production: true }));
  }
  return inputs;
};

const args: Args = {
  passToConfig: true,
  boolean: ['turbo', 'turbopack'],
  resolveInputs: parsed => {
    const dir = getProjectDir(parsed._);
    return dir ? [toConfig('next', join(dir, 'next.config'))] : [];
  },
};

const note = `Knip loads \`next.config.*\` to read Turbopack loaders and alias targets, the custom image loader
(\`images.loaderFile\`) and cache handlers (\`cacheHandler\`, \`cacheHandlers\`) from the composed configuration,
including values a shared configuration factory adds. A configuration file that fails to load is analyzed statically.`;

/** @public */
export const docs = { note };

const plugin: Plugin = {
  title,
  enablers,
  config,
  production,
  isLoadConfigOptional: true,
  resolve,
  resolveConfig,
  resolveFromAST,
  args,
};

export default plugin;
