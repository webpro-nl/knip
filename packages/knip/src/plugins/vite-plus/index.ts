import type { IsPluginEnabled, Plugin, PluginOptions, Resolve } from '../../types/config.ts';
import { findFileWithExtensions, isDirectory } from '../../util/fs.ts';
import type { Input } from '../../util/input.ts';
import { dirname, join, toAbsolute } from '../../util/path.ts';
import { hasDependency, load } from '../../util/plugin.ts';
import { getConfigInputs } from '../tsdown/index.ts';
import { configExtensions } from '../vite/config-env.ts';
import type { ViteConfig, ViteConfigOrFn } from '../vitest/types.ts';
import type { VitePlusConfig } from './types.ts';

// https://github.com/voidzero-dev/vite-plus
// https://github.com/voidzero-dev/vite-plus/blob/48d2e188dd9eadc388c7ebd3eaebb469538fe431/packages/cli/src/resolve-vite-config.ts
// https://github.com/voidzero-dev/vite-plus/blob/48d2e188dd9eadc388c7ebd3eaebb469538fe431/packages/cli/src/pack-bin.ts

const title = 'vite-plus';

const enablers = ['vite-plus'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const entry = ['vite.config.{js,mjs,ts,cjs,mts,cts}'];

export const getTaskInputs = (configs: VitePlusConfig[], options: PluginOptions): Input[] => {
  const commands = new Set<string>();
  const addCommands = (value: unknown) => {
    for (const command of [value].flat()) if (typeof command === 'string') commands.add(command);
  };

  for (const { run, staged } of configs) {
    for (const task of Object.values(run?.tasks ?? {})) {
      addCommands(typeof task === 'string' || Array.isArray(task) ? task : task.command);
    }
    if (typeof staged === 'object') for (const command of Object.values(staged)) addCommands(command);
  }

  return options.getInputsFromScripts(commands, { optionalBinaries: true });
};

const findAncestorViteConfig = (cwd: string, rootCwd: string): string | undefined => {
  let dir = dirname(cwd);
  while (dir !== cwd && (dir === rootCwd || dir.startsWith(`${rootCwd}/`))) {
    const configFile = findFileWithExtensions(join(dir, 'vite.config'), configExtensions);
    if (configFile) return configFile;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return undefined;
};

const loadPackConfig = async (configFile: string): Promise<VitePlusConfig['pack'] | undefined> => {
  try {
    const loaded: ViteConfigOrFn = await load(configFile);
    const cfg: ViteConfig | undefined =
      typeof loaded === 'function' ? await loaded({ command: 'build', mode: 'development' }) : await loaded;
    return cfg?.pack;
  } catch {
    return undefined;
  }
};

const resolvePackForCwd = async (
  configFile: string,
  cwd: string,
  isInherited: boolean,
  hasPositionalOverride: boolean
): Promise<Input[]> => {
  const pack = await loadPackConfig(configFile);
  if (!pack) return [];
  const items = [pack]
    .flat()
    .filter(
      item =>
        item &&
        typeof item === 'object' &&
        (!isInherited || typeof item.cwd !== 'string' || isDirectory(toAbsolute(item.cwd, cwd)))
    )
    .map(item => (hasPositionalOverride ? { ...item, entry: undefined } : item));
  return getConfigInputs(items, cwd);
};

const resolve: Resolve = async options => {
  const inputs: Input[] = [];
  const packCmdsByCwd = new Map<string, { hasConfigCmd: boolean; hasBare: boolean; hasPositional: boolean }>();

  for (const { args, cwd } of options.configArgs ?? []) {
    if (args._[0] !== 'pack' || args.help || args.version) continue;
    let state = packCmdsByCwd.get(cwd);
    if (!state) {
      state = { hasConfigCmd: false, hasBare: false, hasPositional: false };
      packCmdsByCwd.set(cwd, state);
    }
    if (args.config === false) continue;
    state.hasConfigCmd = true;
    if (args._.length > 1) state.hasPositional = true;
    else state.hasBare = true;
  }

  const localConfig = findFileWithExtensions(join(options.cwd, 'vite.config'), configExtensions);
  if (localConfig) {
    const localState = packCmdsByCwd.get(options.cwd);
    if (!localState || localState.hasConfigCmd) {
      const onlyPositional = Boolean(localState && localState.hasPositional && !localState.hasBare);
      inputs.push(...(await resolvePackForCwd(localConfig, options.cwd, false, onlyPositional)));
    }
  }

  for (const [cwd, state] of packCmdsByCwd) {
    if (!state.hasConfigCmd) continue;
    if (cwd === options.cwd && localConfig) continue;
    const directConfig = findFileWithExtensions(join(cwd, 'vite.config'), configExtensions);
    const configFile = directConfig ?? findAncestorViteConfig(cwd, options.rootCwd);
    if (!configFile) continue;
    const onlyPositional = state.hasPositional && !state.hasBare;
    inputs.push(...(await resolvePackForCwd(configFile, cwd, !directConfig, onlyPositional)));
  }

  return inputs;
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  entry,
  resolve,
};

export default plugin;
