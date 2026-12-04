import type { PluginCommand, PluginOptions } from '../../types/config.ts';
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

type ConfigMatcher = (args: ParsedArgs, cwd: string) => boolean;

export const createConfigMatcher = ({ configFileDir, configFilePath }: PluginOptions): ConfigMatcher => {
  let isDefaultConfig: boolean | undefined;
  return (args, cwd) => {
    if (args.config !== undefined)
      return typeof args.config === 'string' && toAbsolute(args.config, cwd) === configFilePath;
    const [action, root] = args._;
    const hasSubcommand =
      action === 'build' || action === 'preview' || action === 'dev' || action === 'serve' || action === 'optimize';
    if (toAbsolute((hasSubcommand ? root : action) ?? '.', cwd) !== configFileDir) return false;
    isDefaultConfig ??= findFileWithExtensions(join(configFileDir, 'vite.config'), configExtensions) === configFilePath;
    return isDefaultConfig;
  };
};

export const getSsrEntrySpecifier = (args: ParsedArgs): string | undefined => {
  if (args.help || args.version || args._[0] !== 'build') return undefined;
  const ssr = Array.isArray(args.ssr) ? args.ssr.at(-1) : args.ssr;
  if (typeof ssr !== 'string' || !ssr || ssr === 'true' || ssr === 'false' || ssr.includes('$')) return undefined;
  return toPosix(ssr);
};

export const getSsrEntries = (commands: PluginCommand[], roots: Set<string>, matchesConfigFile: ConfigMatcher) => {
  const entries = new Set<string>();
  if (!roots.size) return entries;
  for (const { args, cwd } of commands) {
    const ssr = getSsrEntrySpecifier(args);
    if (!ssr || !matchesConfigFile(args, cwd)) continue;
    for (const root of roots) entries.add(toAbsolute(ssr, toAbsolute(root, cwd)));
  }
  return entries;
};

export const getConfigEnvs = (commands: PluginCommand[], matchesConfigFile: ConfigMatcher): ConfigEnv[] => {
  if (!commands.some(({ args }) => args.mode)) return defaultEnvs;

  const envs: ConfigEnv[] = [];
  let hasCustomMode = false;
  for (const { args, cwd } of commands) {
    if (args.help || args.version) continue;
    const [action] = args._;
    const isBuild = action === 'build';
    const isPreview = action === 'preview';
    if (!matchesConfigFile(args, cwd)) continue;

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
