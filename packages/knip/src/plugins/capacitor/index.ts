import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { isFile, loadJSON } from '../../util/fs.ts';
import { toDependency } from '../../util/input.ts';
import { dirname, toAbsolute } from '../../util/path.ts';
import { resolvePackageManifestPath } from '../../util/resolve.ts';
import type { CapacitorConfig, CapacitorPlatform, CapacitorPluginPackage } from './types.ts';

// https://capacitorjs.com/docs/config
// https://github.com/ionic-team/capacitor/blob/8.5.1/cli/src/plugin.ts

const title = 'Capacitor';

const enablers = [/^@capacitor\//];

const config = ['capacitor.config.{json,js,ts}'];

const resolveConfig: ResolveConfig<CapacitorConfig> = async (config, { configFileDir, cwd, manifest }) => {
  const platforms: CapacitorPlatform[] = [];
  const androidDir = toAbsolute(config.android?.path ?? 'android', configFileDir);
  if (isFile(androidDir, 'capacitor.settings.gradle')) platforms.push('android');
  const iosDir = toAbsolute(config.ios?.path ?? 'ios', configFileDir);
  const hasIOS = isFile(iosDir, 'App/Podfile') || isFile(iosDir, 'App/CapApp-SPM/Package.swift');
  if (hasIOS) platforms.push('ios');

  const plugins = new Set<string>(platforms.length ? [] : config.includePlugins);
  const automatic: CapacitorPlatform[] = [];
  for (const platform of platforms) {
    const included = config[platform]?.includePlugins ?? config.includePlugins;
    if (included) {
      for (const name of included) plugins.add(name);
    } else {
      automatic.push(platform);
    }
  }

  if (automatic.length) {
    for (const dependencies of [manifest.dependencies, manifest.devDependencies]) {
      for (const name in dependencies) {
        const path = resolvePackageManifestPath(name, cwd);
        if (!path) continue;
        const pkg: CapacitorPluginPackage = await loadJSON(path);
        const isPlugin = pkg.capacitor
          ? automatic.some(platform => pkg.capacitor?.[platform])
          : isFile(dirname(path), 'plugin.xml');
        if (isPlugin) plugins.add(name);
      }
    }
  }

  return [...plugins, ...platforms.map(platform => `@capacitor/${platform}`)].map(id =>
    toDependency(id, { production: true })
  );
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
};

export default plugin;
