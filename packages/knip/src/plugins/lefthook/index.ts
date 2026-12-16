import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { getGitHookPaths } from '../../util/git.ts';
import { fromBinary, toDependency } from '../../util/input.ts';
import { findByKeyDeep } from '../../util/object.ts';
import { extname, join, toAbsolute } from '../../util/path.ts';

// https://github.com/evilmartians/lefthook
// https://lefthook.dev/configuration/#config-file-name

const title = 'Lefthook';

const enablers = ['lefthook', '@arkweid/lefthook', '@evilmartians/lefthook'];

const configFiles = [
  'lefthook.{yml,yaml,json,jsonc,toml}',
  '.lefthook.{yml,yaml,json,jsonc,toml}',
  '.config/lefthook.{yml,yaml,json,jsonc,toml}',
  'lefthook-local.{yml,yaml,json,jsonc,toml}',
  '.lefthook-local.{yml,yaml,json,jsonc,toml}',
  '.config/lefthook-local.{yml,yaml,json,jsonc,toml}',
];

type Command = {
  run: string;
  root?: string;
};

type Scripts = {
  scripts: Record<string, { runner?: string }>;
};

type ScriptJob = {
  script: string;
  runner?: string;
};

// Lefthook calls `<runner> <source_dir>/<hook>/<script>`
// https://lefthook.dev/configuration/runner
const getScriptCommands = (config: Record<string, unknown>) => {
  const sourceDir = typeof config.source_dir === 'string' ? config.source_dir : '.lefthook';
  const commands: string[] = [];
  for (const [hook, hookConfig] of Object.entries(config)) {
    if (!hookConfig || typeof hookConfig !== 'object') continue;
    for (const { scripts } of findByKeyDeep<Scripts>(hookConfig, 'scripts')) {
      if (!scripts || typeof scripts !== 'object') continue;
      for (const [script, options] of Object.entries(scripts)) {
        if (options?.runner) commands.push(`${options.runner} ${join(sourceDir, hook, script)}`);
      }
    }
    for (const job of findByKeyDeep<ScriptJob>(hookConfig, 'script')) {
      if (job.runner && typeof job.script === 'string')
        commands.push(`${job.runner} ${join(sourceDir, hook, job.script)}`);
    }
  }
  return commands;
};

const findCommands = (value: unknown, parentRoot?: string, commands: Command[] = []) => {
  if (!value || typeof value !== 'object') return commands;
  const root = 'root' in value && typeof value.root === 'string' && value.root ? value.root : parentRoot;
  if ('run' in value && typeof value.run === 'string') commands.push({ run: value.run, root });
  for (const item of Object.values(value)) findCommands(item, root, commands);
  return commands;
};

const resolveConfig: ResolveConfig = async (localConfig, options) => {
  if (options.isProduction) return [];

  const { manifest, configFileName, cwd, getInputsFromScripts } = options;

  const inputs = manifest.devDependencies ? Object.keys(manifest.devDependencies).map(id => toDependency(id)) : [];

  if (extname(configFileName) !== '') {
    const scripts = findCommands(localConfig).flatMap(command => {
      const deps = getInputsFromScripts([command.run], { ...options, optionalBinaries: true });
      const dir = command.root ? toAbsolute(command.root, options.rootCwd) : cwd;
      return deps.flatMap(dependency => ({ ...dependency, dir }));
    });

    const hookScriptInputs = getInputsFromScripts(getScriptCommands(localConfig), {
      ...options,
      optionalBinaries: true,
    });

    const lefthook = process.env.CI
      ? enablers.filter(dependency => inputs.some(d => d.specifier === dependency)).map(id => toDependency(id))
      : [];

    return [...scripts, ...hookScriptInputs, ...lefthook];
  }

  const script = localConfig;

  if (!script) return [];

  const scriptInputs = getInputsFromScripts(script);
  const matches = scriptInputs.find(dep => inputs.some(d => d.specifier === fromBinary(dep)));
  return matches ? [matches] : [];
};

const plugin: Plugin = {
  title,
  enablers,
  config: options => [...configFiles, ...getGitHookPaths('.git/hooks', true, options.cwd)],
  resolveConfig,
};

export default plugin;
