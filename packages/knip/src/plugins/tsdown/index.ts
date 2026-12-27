import type { Expression, Program } from 'oxc-parser';
import type { Args } from '../../types/args.ts';
import type { IsLoadConfig, Plugin, PluginOptions, ResolveConfig, ResolveFromAST } from '../../types/config.ts';
import {
  collectPropertyValues,
  findProperty,
  getStaticShapeValue,
  resolveObjectArg,
  unwrapExpression,
} from '../../typescript/ast-helpers.ts';
import { arrayify } from '../../util/array.ts';
import { type Input, toDependency, toEntry } from '../../util/input.ts';
import { isObject } from '../../util/validation.ts';
import type { Entry, Options, ToolOption, TsdownConfig } from './types.ts';

// https://github.com/rolldown/tsdown/blob/main/src/options/index.ts

const title = 'tsdown';

const enablers = ['tsdown'];

const config = ['tsdown.config.{ts,mts,cts,js,mjs,cjs,json}', 'package.json'];

const sourcemapModes = new Set(['inline', 'hidden']);
const subcommands = new Set(['create', 'migrate']);

const isLoadConfig: IsLoadConfig = ({ configFileName }) =>
  configFileName === 'package.json' || configFileName.endsWith('.json');

const normalizeEntry = (entry: Entry | undefined): string[] => {
  if (!entry) return [];

  if (typeof entry === 'string') {
    return [entry];
  }

  if (Array.isArray(entry)) {
    return entry.flatMap(normalizeEntry);
  }

  return Object.values(entry).flatMap(value => (Array.isArray(value) ? value : [value]));
};

const getInputsFromCommands = (commands: Set<string> | string[], options: PluginOptions) => {
  const inputs = options.getInputsFromScripts(commands);
  for (const input of inputs) input.dir ??= options.cwd;
  return inputs;
};

const isEnabled = (option: ToolOption | undefined) => (isObject(option) ? option.enabled !== false : Boolean(option));

const getToolInputs = ({ publint, attw }: Pick<Options, 'publint' | 'attw'>): Input[] => [
  ...(isEnabled(publint) ? [toDependency('publint', { optional: true })] : []),
  ...(isEnabled(attw) ? [toDependency('@arethetypeswrong/core', { optional: true })] : []),
];

const getConfigObjects = (program: Program) => {
  const bindings = new Map<string, Expression | null>();
  for (const node of program.body) {
    if (node.type === 'VariableDeclaration') {
      for (const { id, init } of node.declarations) if (id.type === 'Identifier') bindings.set(id.name, init);
    } else if (node.type === 'ExportDefaultDeclaration') {
      let config = unwrapExpression(node.declaration);
      if (config.type === 'Identifier') config = bindings.get(config.name) ?? config;
      if (config.type === 'CallExpression') config = unwrapExpression(config.arguments[0]);
      return (config?.type === 'ArrayExpression' ? config.elements : [config]).map(resolveObjectArg);
    }
  }
  return [];
};

const getToolOption = (config: any, name: string): ToolOption => {
  const value = findProperty(config, name);
  return value ? (getStaticShapeValue(value, { enabled: true }) ?? true) : false;
};

export const resolveOptions = (config: Options, options: PluginOptions): Input[] => [
  ...normalizeEntry(config.entry).map(id => toEntry(id, { production: true, allowIncludeExports: true })),
  ...arrayify(config.deps?.neverBundle).map(id => toDependency(id, { optional: true })),
  ...(typeof config.onSuccess === 'string' ? getInputsFromCommands([config.onSuccess], options) : []),
  ...getToolInputs(config),
];

const resolveConfig: ResolveConfig<TsdownConfig> = async (config, options) => {
  if (typeof config === 'function') config = await config({});
  return [config].flat().flatMap(config => resolveOptions(config, options));
};

const resolveFromAST: ResolveFromAST = (program, options) => [
  ...Array.from(collectPropertyValues(program, 'entry'), id =>
    toEntry(id, { production: true, allowIncludeExports: true })
  ),
  ...Array.from(collectPropertyValues(program, 'neverBundle'), id => toDependency(id, { optional: true })),
  ...getInputsFromCommands(collectPropertyValues(program, 'onSuccess'), options),
  ...getConfigObjects(program).flatMap(config =>
    getToolInputs({ publint: getToolOption(config, 'publint'), attw: getToolOption(config, 'attw') })
  ),
];

const args: Args = {
  config: true,
  args: args => {
    if (subcommands.has(args[0])) return [];
    return args.filter((arg, index) => {
      const previous = args[index - 1];
      if (previous === '--sourcemap' && sourcemapModes.has(arg)) return false;
      return previous !== '--watch' || arg.startsWith('-');
    });
  },
  boolean: [
    'attw',
    'clean',
    'deps.skip-node-modules-bundle',
    'deps.skipNodeModulesBundle',
    'devtools',
    'dts',
    'exe',
    'exports',
    'fail-on-warn',
    'failOnWarn',
    'minify',
    'publint',
    'report',
    'shims',
    'silent',
    'sourcemap',
    'treeshake',
    'unbundle',
    'unused',
    'write',
  ],
  fromArgs: ['on-success', 'onSuccess'],
  resolveInputs: parsed => [
    ...[...parsed._, ...normalizeEntry(parsed.entry)].map(id =>
      toEntry(id, { production: true, allowIncludeExports: true })
    ),
    ...[parsed.deps?.neverBundle, parsed.deps?.['never-bundle'], parsed.external]
      .flat()
      .filter(id => typeof id === 'string')
      .map(id => toDependency(id, { optional: true })),
    ...getToolInputs({ publint: parsed.publint, attw: parsed.attw }),
  ],
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  isLoadConfig,
  resolveConfig,
  resolveFromAST,
  args,
};

export default plugin;
