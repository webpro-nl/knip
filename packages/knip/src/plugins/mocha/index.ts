import type { IsPluginEnabled, Plugin, ResolveConfig } from '../../types/config.ts';
import { type Input, toModule, toEntryPath, toEntry } from '../../util/input.ts';
import type { ParsedArgs } from '../../util/parse-args.ts';
import { isDirectory } from '../../util/fs.ts';
import { hasDependency } from '../../util/plugin.ts';
import type { MochaConfig } from './types.ts';

// https://mochajs.org/#configuring-mocha-nodejs
// https://github.com/mochajs/mocha/blob/v12.0.3/lib/reporters/index.cjs

const title = 'Mocha';

const enablers = ['mocha'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['.mocharc.{js,cjs,mjs,json,jsonc,yml,yaml}', 'package.json'];

const entry = ['**/test/*.{js,cjs,mjs}'];

const defaultExtensions = ['js', 'cjs', 'mjs'];

export const builtInReporters = new Set([
  'Base',
  'base',
  'Dot',
  'dot',
  'Doc',
  'doc',
  'TAP',
  'tap',
  'JSON',
  'json',
  'HTML',
  'html',
  'List',
  'list',
  'Min',
  'min',
  'Spec',
  'spec',
  'Nyan',
  'nyan',
  'XUnit',
  'xunit',
  'Markdown',
  'markdown',
  'Progress',
  'progress',
  'Landing',
  'landing',
  'JSONStream',
  'json-stream',
  'GithubActions',
  'github-actions',
]);

const nodeOptionModule = /^(?:import|require|loader|experimental-loader)=(.+)$/;

const isExternalReporter = (reporter: unknown): reporter is string =>
  typeof reporter === 'string' && !builtInReporters.has(reporter);

const getTestFileSuffix = (option: unknown) => {
  const extensions = [option ?? []]
    .flat()
    .flatMap(value => String(value).split(','))
    .map(extension => extension.replace(/^\./, ''));
  const list = extensions.length > 0 ? extensions : defaultExtensions;
  return list.length === 1 ? `*.${list[0]}` : `*.{${list.join(',')}}`;
};

const toSpecPattern = (spec: string, cwd: string, recursive: unknown, suffix: string) =>
  isDirectory(cwd, spec) ? `${spec.replace(/\/$/, '')}/${recursive ? '**/' : ''}${suffix}` : spec;

const resolveConfig: ResolveConfig<MochaConfig> = (localConfig, options) => {
  const suffix = getTestFileSuffix(localConfig.extension);
  const entryPatterns = localConfig.spec
    ? [localConfig.spec].flat().map(spec => toSpecPattern(spec, options.cwd, localConfig.recursive, suffix))
    : [`**/test/${localConfig.recursive ? '**/' : ''}${suffix}`];
  const ignore = [localConfig.ignore ?? [], localConfig.exclude ?? []].flat();
  const files = localConfig.file ? [localConfig.file].flat() : [];
  const require = localConfig.require ? [localConfig.require].flat() : [];
  const nodeOptions = localConfig['node-option'] ? [localConfig['node-option']].flat() : undefined;
  const preload = nodeOptions
    ? nodeOptions.flatMap(option => option.match(nodeOptionModule)?.[1] ?? [])
    : [localConfig.import ?? [], localConfig.loader ?? []].flat();

  const inputs: Input[] = [];
  inputs.push(...entryPatterns.map(id => toEntry(id)));
  inputs.push(...ignore.map(id => toEntry(`!${id}`)));
  inputs.push(...files.map(id => toEntryPath(id, { dir: options.cwd })));
  inputs.push(...require.map(id => toModule(id, { dir: options.cwd })));
  inputs.push(...preload.map(id => toModule(id, { dir: options.cwd })));
  if (isExternalReporter(localConfig.reporter)) inputs.push(toModule(localConfig.reporter, { dir: options.cwd }));
  return inputs;
};

const args = {
  nodeImportArgs: true,
  boolean: [
    'allow-uncaught',
    'async-only',
    'bail',
    'check-leaks',
    'colors',
    'delay',
    'diff',
    'dry-run',
    'exit',
    'forbid-only',
    'forbid-pending',
    'inline-diffs',
    'invert',
    'parallel',
    'recursive',
    'sort',
    'watch',
  ],
  alias: {
    'async-only': ['A'],
    bail: ['b'],
    colors: ['c'],
    fgrep: ['f'],
    grep: ['g'],
    invert: ['i'],
    jobs: ['j'],
    'node-option': ['n'],
    parallel: ['p'],
    reporter: ['R'],
    'reporter-option': ['O'],
    slow: ['s'],
    sort: ['S'],
    timeout: ['t'],
    ui: ['u'],
    watch: ['w'],
  },
  string: ['extension', 'file', 'ignore', 'reporter', 'spec'],
  config: ['config'],
  resolveInputs: (parsed: ParsedArgs, { cwd }: { cwd: string }) => {
    const suffix = getTestFileSuffix(parsed.extension);
    const inputs: Input[] = [];
    const operands = [...parsed._, ...(parsed['--'] ?? []).filter(value => !value.startsWith('-'))];
    for (const value of [...operands, ...[parsed.spec ?? []].flat(), ...[parsed.file ?? []].flat()].map(String))
      inputs.push(toEntry(toSpecPattern(value, cwd, parsed.recursive, suffix)));
    for (const value of [parsed.ignore ?? []].flat()) inputs.push(toEntry(`!${String(value)}`));
    if (isExternalReporter(parsed.reporter)) inputs.push(toModule(parsed.reporter));
    return inputs;
  },
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  entry,
  resolveConfig,
  args,
};

export default plugin;
