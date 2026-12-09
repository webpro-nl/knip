import compiler from '../../compilers/html.ts';
import type {
  GetScriptCommands,
  IsPluginEnabled,
  Plugin,
  RegisterCompilers,
  Resolve,
  ResolveConfig,
} from '../../types/config.ts';
import { isFile } from '../../util/fs.ts';
import { type Input, toModule, toEntry, toIgnore } from '../../util/input.ts';
import parseArgs from '../../util/parse-args.ts';
import type { BunfigConfig } from './types.ts';

// https://bun.sh/docs/cli/test
// https://bun.sh/docs/runtime/bunfig
// https://github.com/oven-sh/bun/blob/bun-v1.4.5/src/bunfig/bunfig.rs

const title = 'Bun';

const enablers =
  'This plugin is enabled when a `bun.lock` or `bun.lockb` file is found or a `bun test` script is configured.';

const patterns = ['**/*.{test,spec}.{js,jsx,ts,tsx}', '**/*_{test,spec}.{js,jsx,ts,tsx}'];

const getBunTest = (script: string, cwd: string, getScriptCommands: GetScriptCommands) => {
  for (const { binary, args } of getScriptCommands(script, cwd)) {
    if (binary !== 'bun') continue;
    const parsed = parseArgs(args, { string: ['timeout', 'rerun-each', 'preload'] });
    if (parsed._[0] === 'test') return parsed;
  }
};

const hasBunTest = (scripts: Record<string, string> | undefined, cwd: string, getScriptCommands: GetScriptCommands) =>
  scripts &&
  Object.values(scripts).some(script => typeof script === 'string' && getBunTest(script, cwd, getScriptCommands));

const isEnabled: IsPluginEnabled = ({ cwd, manifest, getScriptCommands }) =>
  isFile(cwd, 'bun.lock') || isFile(cwd, 'bun.lockb') || !!hasBunTest(manifest.scripts, cwd, getScriptCommands);

const config = ['bunfig.toml'];

const resolveConfig: ResolveConfig<BunfigConfig> = localConfig => {
  const inputs: Input[] = [];
  const runtime = [localConfig.preload, localConfig.serve?.static?.plugins].flat();
  for (const specifier of runtime) if (specifier) inputs.push(toModule(specifier, { production: true }));
  for (const specifier of [localConfig.test?.preload].flat()) if (specifier) inputs.push(toModule(specifier));
  return inputs;
};

// Bun reads only `./`, `../` and `/` arguments as paths; any other argument filters test files by path
const isPath = (arg: string) => /^\.{0,2}\//.test(arg);

const toFilterPatterns = (filter: string) => {
  if (filter === '.') return patterns;
  if (/\.[cm]?[jt]sx?$/.test(filter)) return [`**/*${filter}`];
  return [
    ...patterns.map(pattern => `**/*${filter}*/${pattern}`),
    ...patterns.map(pattern => pattern.replace('**/*', `**/*${filter}*`)),
  ];
};

const toPatterns = (arg: string) => {
  if (/[*{?]/.test(arg)) return [arg];
  if (!isPath(arg)) return toFilterPatterns(arg);
  if (/\.\w+$/.test(arg)) return [arg];
  const dir = arg.replace(/\/+$/, '');
  return patterns.map(pattern => `${dir}/${pattern}`);
};

const resolve: Resolve = options => {
  const scripts = { ...options.rootManifest?.scripts, ...options.manifest.scripts };
  const inputs: Input[] = [toIgnore('bun', 'dependencies')];
  for (const [name, script] of Object.entries(scripts)) {
    if (typeof script !== 'string') continue;
    const cwd = options.manifest.scripts?.[name] !== undefined ? options.cwd : options.rootCwd;
    const parsed = getBunTest(script, cwd, options.getScriptCommands);
    if (!parsed) continue;
    const targets = cwd === options.cwd ? parsed._.slice(1) : [];
    for (const pattern of targets.length === 0 ? patterns : targets.flatMap(toPatterns)) inputs.push(toEntry(pattern));
    for (const specifier of [parsed.preload ?? []].flat()) inputs.push(toModule(specifier));
  }
  return inputs;
};

const registerCompilers: RegisterCompilers = ({ registerEntryCompiler }) =>
  registerEntryCompiler({ extension: '.html', compiler });

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  resolve,
  resolveConfig,
  registerCompilers,
};

export default plugin;
