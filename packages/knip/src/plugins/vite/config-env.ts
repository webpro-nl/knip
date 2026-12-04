import type { PluginOptions } from '../../types/config.ts';
import { findFileWithExtensions } from '../../util/fs.ts';
import type { ParsedArgs } from '../../util/parse-args.ts';
import { join, toAbsolute, toPosix } from '../../util/path.ts';
import { load } from '../../util/plugin.ts';
import type { ConfigEnv, ViteConfig, ViteConfigOrFn } from '../vitest/types.ts';

const defaultEnvs: ConfigEnv[] = [
  { command: 'serve', mode: 'development' },
  { command: 'serve', mode: 'production' },
  { command: 'build', mode: 'development' },
  { command: 'build', mode: 'production' },
];

export const configExtensions = ['.js', '.mjs', '.ts', '.cjs', '.mts', '.cts'];

const subcommands = new Set(['build', 'preview', 'dev', 'serve', 'optimize']);

export const getCliRootArg = (args: ParsedArgs): string | undefined => {
  const [action, root] = args._;
  const target = subcommands.has(action) ? root : action;
  return typeof target === 'string' && target && !target.includes('$') ? target : undefined;
};

const getCommandEnv = (args: ParsedArgs) => {
  const [action] = args._;
  const isBuild = action === 'build';
  const isPreview = action === 'preview';
  const defaultMode = isBuild || isPreview ? 'production' : 'development';
  const mode = typeof args.mode === 'string' && args.mode && !args.mode.includes('$') ? args.mode : defaultMode;
  return { command: isBuild ? ('build' as const) : ('serve' as const), mode, isPreview };
};

const matchesConfig = (
  args: ParsedArgs,
  cwd: string,
  configFileDir: string,
  configFilePath: string,
  getDefaultConfig: () => string | undefined
): boolean => {
  if (args.config !== undefined) {
    return typeof args.config === 'string' && toAbsolute(args.config, cwd) === configFilePath;
  }
  const target = getCliRootArg(args);
  if (toAbsolute(target ?? '.', cwd) !== configFileDir) return false;
  return getDefaultConfig() === configFilePath;
};

export const getConfigEnvs = ({ configArgs, configFileDir, configFilePath }: PluginOptions): ConfigEnv[] => {
  if (!configArgs?.some(({ args }) => args.mode)) return defaultEnvs;

  const envs: ConfigEnv[] = [];
  let hasCustomMode = false;
  let defaultConfig: string | undefined;
  let hasResolvedDefault = false;
  const getDefaultConfig = () => {
    if (!hasResolvedDefault) {
      hasResolvedDefault = true;
      defaultConfig = findFileWithExtensions(join(configFileDir, 'vite.config'), configExtensions);
    }
    return defaultConfig;
  };
  for (const { args, cwd } of configArgs) {
    if (args.help || args.version) continue;
    if (!matchesConfig(args, cwd, configFileDir, configFilePath, getDefaultConfig)) continue;
    const [action] = args._;
    const isBuild = action === 'build';
    const isPreview = action === 'preview';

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

export const getViteRoots = (
  { configArgs, configFileDir, configFilePath }: PluginOptions,
  defaultViteRoot: string,
  env?: ConfigEnv
): string[] => {
  if (!configArgs) return [defaultViteRoot];
  const matchedRoots = new Set<string>();
  const envRoots = new Set<string>();
  let defaultConfig: string | undefined;
  let hasResolvedDefault = false;
  const getDefaultConfig = () => {
    if (!hasResolvedDefault) {
      hasResolvedDefault = true;
      defaultConfig = findFileWithExtensions(join(configFileDir, 'vite.config'), configExtensions);
    }
    return defaultConfig;
  };
  for (const { args, cwd } of configArgs) {
    if (args.help || args.version) continue;
    if (!matchesConfig(args, cwd, configFileDir, configFilePath, getDefaultConfig)) continue;
    const root = getCliRootArg(args);
    const resolvedRoot = root ? toAbsolute(root, cwd) : defaultViteRoot;
    matchedRoots.add(resolvedRoot);
    if (!env) {
      envRoots.add(resolvedRoot);
      continue;
    }
    const cmd = getCommandEnv(args);
    if (cmd.command === env.command && cmd.mode === env.mode) {
      if (env.command !== 'build' || env.isSsrBuild === undefined || env.isSsrBuild === Boolean(args.ssr)) {
        envRoots.add(resolvedRoot);
      }
    }
  }
  if (envRoots.size > 0) return Array.from(envRoots);
  if (matchedRoots.size > 0) return Array.from(matchedRoots);
  return [defaultViteRoot];
};

export const getBuildSsrRoots = (
  { configArgs, configFileDir, configFilePath }: PluginOptions,
  viteRoot: string,
  env?: ConfigEnv
): string[] => {
  if (env && env.command !== 'build') return [];
  if (!configArgs) return [viteRoot];
  const roots = new Set<string>();
  let hasMatchingConfigCommand = false;
  let defaultConfig: string | undefined;
  let hasResolvedDefault = false;
  const getDefaultConfig = () => {
    if (!hasResolvedDefault) {
      hasResolvedDefault = true;
      defaultConfig = findFileWithExtensions(join(configFileDir, 'vite.config'), configExtensions);
    }
    return defaultConfig;
  };
  for (const { args, cwd } of configArgs) {
    if (args.help || args.version || args._[0] !== 'build') continue;
    if (!matchesConfig(args, cwd, configFileDir, configFilePath, getDefaultConfig)) continue;
    hasMatchingConfigCommand = true;
    if (args.ssr !== undefined) continue;
    const mode = typeof args.mode === 'string' && args.mode && !args.mode.includes('$') ? args.mode : 'production';
    if (env && env.mode !== mode) continue;
    if (env && env.isSsrBuild) continue;
    const root = getCliRootArg(args);
    roots.add(root ? toAbsolute(root, cwd) : viteRoot);
  }
  return hasMatchingConfigCommand ? Array.from(roots) : [viteRoot];
};

const resolveConfigRoot = async (configFile: string, cwd: string, mode: string): Promise<string> => {
  try {
    const loaded: ViteConfigOrFn = await load(configFile);
    const env: ConfigEnv = { command: 'build', mode, isSsrBuild: true, ssrBuild: true, isPreview: false };
    const cfg: ViteConfig | undefined = typeof loaded === 'function' ? await loaded(env) : await loaded;
    return typeof cfg?.root === 'string' ? toAbsolute(cfg.root, cwd) : cwd;
  } catch {
    return cwd;
  }
};

export const getCliSsrEntries = async ({ configArgs }: PluginOptions): Promise<string[]> => {
  if (!configArgs) return [];
  const entries: string[] = [];
  for (const { args, cwd } of configArgs) {
    if (args.help || args.version || !args.ssr || args._[0] !== 'build') continue;
    const ssrValues = [args.ssr]
      .flat()
      .filter((ssr): ssr is string => typeof ssr === 'string' && Boolean(ssr) && !ssr.includes('$'));
    if (ssrValues.length === 0) continue;

    const root = getCliRootArg(args);
    let ssrRoot: string;
    if (root) {
      ssrRoot = toAbsolute(root, cwd);
    } else {
      const configFile =
        typeof args.config === 'string'
          ? toAbsolute(args.config, cwd)
          : args.config === undefined
            ? findFileWithExtensions(join(cwd, 'vite.config'), configExtensions)
            : undefined;
      const mode = typeof args.mode === 'string' && args.mode && !args.mode.includes('$') ? args.mode : 'production';
      ssrRoot = configFile ? await resolveConfigRoot(configFile, cwd, mode) : cwd;
    }

    for (const ssr of ssrValues) {
      entries.push(toAbsolute(toPosix(ssr), ssrRoot));
    }
  }
  return entries;
};
