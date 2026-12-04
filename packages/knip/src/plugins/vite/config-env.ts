import type { PluginOptions } from '../../types/config.ts';
import { findFileWithExtensions } from '../../util/fs.ts';
import { join, toAbsolute } from '../../util/path.ts';
import type { ConfigEnv } from '../vitest/types.ts';

const defaultEnvs: ConfigEnv[] = [
  { command: 'serve', mode: 'development' },
  { command: 'serve', mode: 'production' },
  { command: 'build', mode: 'development' },
  { command: 'build', mode: 'production' },
];

export const configExtensions = ['.js', '.mjs', '.ts', '.cjs', '.mts', '.cts'];

export const getConfigEnvs = ({ configArgs, configFileDir, configFilePath }: PluginOptions): ConfigEnv[] => {
  if (!configArgs?.some(({ args }) => args.mode)) return defaultEnvs;

  const envs: ConfigEnv[] = [];
  let hasCustomMode = false;
  let defaultConfig: string | undefined;
  for (const { args, cwd } of configArgs) {
    if (args.help || args.version) continue;
    const [action, root] = args._;
    const isBuild = action === 'build';
    const isPreview = action === 'preview';
    if (args.config !== undefined) {
      if (typeof args.config !== 'string' || toAbsolute(args.config, cwd) !== configFilePath) continue;
    } else {
      const hasSubcommand = isBuild || isPreview || action === 'dev' || action === 'serve' || action === 'optimize';
      if (toAbsolute((hasSubcommand ? root : action) ?? '.', cwd) !== configFileDir) continue;
      defaultConfig ??= findFileWithExtensions(join(configFileDir, 'vite.config'), configExtensions);
      if (defaultConfig !== configFilePath) continue;
    }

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
