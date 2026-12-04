import type { PluginOptions } from '../../types/config.ts';
import { findFileWithExtensions } from '../../util/fs.ts';
import type { ParsedArgs } from '../../util/parse-args.ts';
import { join, toAbsolute, toPosix } from '../../util/path.ts';
import type { ConfigEnv } from '../vitest/types.ts';

const defaultEnvs: ConfigEnv[] = [
  { command: 'serve', mode: 'development' },
  { command: 'serve', mode: 'production' },
  { command: 'build', mode: 'development' },
  { command: 'build', mode: 'production' },
];

export const configExtensions = ['.js', '.mjs', '.ts', '.cjs', '.mts', '.cts'];

const matchesConfigFile = (
  args: ParsedArgs,
  cwd: string,
  configFileDir: string,
  configFilePath: string,
  getDefaultConfig: () => string | undefined
) => {
  if (args.config !== undefined) {
    return typeof args.config === 'string' && toAbsolute(args.config, cwd) === configFilePath;
  }
  const [action, root] = args._;
  const hasSubcommand =
    action === 'build' || action === 'preview' || action === 'dev' || action === 'serve' || action === 'optimize';
  if (toAbsolute((hasSubcommand ? root : action) ?? '.', cwd) !== configFileDir) return false;
  return getDefaultConfig() === configFilePath;
};

export const getSsrEntrySpecifier = (args: ParsedArgs): string | undefined => {
  if (args.help || args.version || args._[0] !== 'build') return undefined;
  const ssr = Array.isArray(args.ssr) ? args.ssr.at(-1) : args.ssr;
  if (typeof ssr !== 'string' || !ssr || ssr === 'true' || ssr === 'false' || ssr.includes('$')) return undefined;
  return toPosix(ssr);
};

export const getSsrEntries = (
  { configArgs, configFileDir, configFilePath }: PluginOptions,
  configRoot: string | undefined,
  env?: ConfigEnv
): string[] => {
  if (!configArgs) return [];
  if (env && (env.command !== 'build' || env.isSsrBuild === false)) return [];
  let defaultConfig: string | undefined;
  let checkedDefaultConfig = false;
  const getDefaultConfig = () => {
    if (!checkedDefaultConfig) {
      checkedDefaultConfig = true;
      defaultConfig = findFileWithExtensions(join(configFileDir, 'vite.config'), configExtensions);
    }
    return defaultConfig;
  };
  const entries: string[] = [];
  for (const { args, cwd } of configArgs) {
    const ssr = getSsrEntrySpecifier(args);
    if (!ssr) continue;
    if (!matchesConfigFile(args, cwd, configFileDir, configFilePath, getDefaultConfig)) continue;
    if (env) {
      const mode = typeof args.mode === 'string' && args.mode && !args.mode.includes('$') ? args.mode : 'production';
      if (mode !== env.mode) continue;
    }
    const root = toAbsolute(configRoot ?? '.', cwd);
    entries.push(toAbsolute(ssr, root));
  }
  return entries;
};

export const getConfigEnvs = ({ configArgs, configFileDir, configFilePath }: PluginOptions): ConfigEnv[] => {
  if (!configArgs?.some(({ args }) => args.mode)) return defaultEnvs;

  const envs: ConfigEnv[] = [];
  let hasCustomMode = false;
  let defaultConfig: string | undefined;
  let checkedDefaultConfig = false;
  const getDefaultConfig = () => {
    if (!checkedDefaultConfig) {
      checkedDefaultConfig = true;
      defaultConfig = findFileWithExtensions(join(configFileDir, 'vite.config'), configExtensions);
    }
    return defaultConfig;
  };
  for (const { args, cwd } of configArgs) {
    if (args.help || args.version) continue;
    const [action] = args._;
    const isBuild = action === 'build';
    const isPreview = action === 'preview';
    if (!matchesConfigFile(args, cwd, configFileDir, configFilePath, getDefaultConfig)) continue;

    const { mode } = args;
    if (mode !== undefined && (typeof mode !== 'string' || !mode || mode.includes('$'))) continue;
    const defaultMode = isBuild || isPreview ? 'production' : 'development';
    const command = isBuild ? 'build' : 'serve';
    const envMode = mode ?? defaultMode;
    const isCustomMode = envMode !== defaultMode;
    if (isCustomMode) hasCustomMode = true;
    const probeSsr = isBuild && !isCustomMode && args.ssr === undefined;
    const isSsrBuild = probeSsr ? undefined : isBuild && Boolean(args.ssr);
    if (
      !envs.some(
        env =>
          env.command === command &&
          env.mode === envMode &&
          env.isSsrBuild === isSsrBuild &&
          env.isPreview === isPreview
      )
    )
      envs.push({ command, mode: envMode, isSsrBuild, isPreview });
  }
  return hasCustomMode ? envs : defaultEnvs;
};
