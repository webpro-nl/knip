import { registerHtmlEntryCompiler } from '../../compilers/html.ts';
import type { Args } from '../../types/args.ts';
import type { GetScriptCommands, IsPluginEnabled, Plugin, Resolve, ResolveConfig } from '../../types/config.ts';
import { isFile } from '../../util/fs.ts';
import { type Input, toDependency, toModule, toEntry, toIgnore } from '../../util/input.ts';
import parseArgs from '../../util/parse-args.ts';
import { isInternal } from '../../util/path.ts';
import { resolvePluginSpecifier } from '../eslint/helpers.ts';
import type { BunfigConfig } from './types.ts';

// https://bun.sh/docs/cli/test
// https://bun.sh/docs/runtime/bunfig
// https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/bunfig/bunfig.rs
// https://bun.sh/docs/pm/security-scanner-api
// https://bun.sh/docs/lint/plugins
// https://github.com/oven-sh/bun/blob/bun-v1.5.0/src/lint/driver/configs.rs

const title = 'Bun';

const enablers =
  'This plugin is enabled when a `bun.lock` or `bun.lockb` file is found or a `bun test` script is configured.';

const pattern = '**/*{.,_}{test,spec}.{js,jsx,ts,tsx,mjs,cjs,mts,cts}';

const getBunTest = (script: string, cwd: string, getScriptCommands: GetScriptCommands) => {
  if (!script.includes('bun')) return;
  for (const { binary, args } of getScriptCommands(script, cwd)) {
    if (binary !== 'bun') continue;
    const parsed = parseArgs(args, { string: ['timeout', 'rerun-each', 'preload'] });
    if (parsed._[0] === 'test') return parsed;
  }
};

const hasBunTest = (scripts: Record<string, string> | undefined, cwd: string, getScriptCommands: GetScriptCommands) => {
  for (const name in scripts) {
    const script = scripts[name];
    if (typeof script === 'string' && getBunTest(script, cwd, getScriptCommands)) return true;
  }
  return false;
};

const isEnabled: IsPluginEnabled = ({ cwd, manifest, getScriptCommands }) =>
  isFile(cwd, 'bun.lock') || isFile(cwd, 'bun.lockb') || hasBunTest(manifest.scripts, cwd, getScriptCommands);

const config = ['bunfig.toml'];

const resolveConfig: ResolveConfig<BunfigConfig> = localConfig => {
  const inputs: Input[] = [];
  const runtime = [localConfig.preload, localConfig.serve?.static?.plugins].flat();
  for (const specifier of runtime) if (specifier) inputs.push(toModule(specifier, { production: true }));
  for (const specifier of [localConfig.test?.preload].flat()) if (specifier) inputs.push(toModule(specifier));
  const scanner = localConfig.install?.security?.scanner;
  if (scanner) inputs.push(toModule(scanner));
  for (const plugin of localConfig.lint?.plugins ?? []) {
    const specifier = typeof plugin === 'string' ? plugin : plugin.specifier;
    if (isInternal(specifier)) {
      inputs.push(toModule(specifier));
      continue;
    }
    const name = resolvePluginSpecifier(specifier);
    inputs.push(toDependency(name, { optional: true }));
    if (name !== specifier && specifier.startsWith('@')) inputs.push(toDependency(specifier, { optional: true }));
  }
  return inputs;
};

// Bun reads only `./`, `../` and `/` arguments as paths; any other argument filters test files by path
const isPath = (arg: string) => /^\.{0,2}\//.test(arg);

const toFilterPattern = (filter: string) => {
  if (filter === '.') return pattern;
  if (/\.[cm]?[jt]sx?$/.test(filter)) return `**/*${filter}`;
  return pattern.replace('**/*', `**/*${filter}*{/**/*,}`);
};

const toPattern = (arg: string) => {
  if (/[*{?]/.test(arg)) return arg;
  if (!isPath(arg)) return toFilterPattern(arg);
  if (/\.\w+$/.test(arg)) return arg;
  return `${arg.replace(/\/+$/, '')}/${pattern}`;
};

const resolve: Resolve = options => {
  const inputs: Input[] = [toIgnore('bun', 'dependencies')];
  if (
    options.cwd !== options.rootCwd &&
    hasBunTest(options.rootManifest?.scripts, options.rootCwd, options.getScriptCommands)
  )
    inputs.push(toEntry(pattern));
  return inputs;
};

const args: Args = {
  boolean: ['coverage'],
  string: ['timeout', 'rerun-each', 'preload'],
  alias: { preload: ['r', 'require', 'import'] },
  resolveInputs: parsed => {
    const inputs: Input[] = [];
    for (const id of parsed._.length === 0 ? [pattern] : parsed._.map(toPattern)) inputs.push(toEntry(id));
    for (const specifier of [parsed.preload ?? []].flat()) inputs.push(toModule(specifier));
    return inputs;
  },
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  resolve,
  resolveConfig,
  args,
  registerCompilers: registerHtmlEntryCompiler,
};

export default plugin;
