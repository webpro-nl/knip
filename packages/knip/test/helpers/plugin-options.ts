import type { IsPluginEnabled, PluginOptions, WorkspaceConfiguration } from '../../src/types/config.ts';
import type { PackageJson } from '../../src/types/package-json.ts';
import type { PluginName } from '../../src/types/PluginNames.ts';
import { createManifest } from '../../src/util/package-json.ts';
import { basename, dirname } from '../../src/util/path.ts';

export const createWorkspaceConfig = (): WorkspaceConfiguration => ({
  entry: [],
  project: [],
  paths: {},
  ignore: [],
  ignoreFiles: [],
  ignoreGlobalBinaries: true,
  ignoreExportsUsedInFile: false,
  isIncludeEntryExports: false,
  isIncludeExportsUsedInSignatures: false,
  isIncludeSubpathExports: false,
});

export const createIsEnabledOptions = (cwd: string, pkg: PackageJson = {}): Parameters<IsPluginEnabled>[0] => {
  const manifest = createManifest(pkg);
  return {
    cwd,
    rootCwd: cwd,
    manifest,
    dependencies: manifest.allDependencies,
    config: createWorkspaceConfig(),
    getScriptCommands: () => [],
  };
};

export const createPluginOptions = (pluginName: PluginName, cwd: string, configFilePath: string): PluginOptions => {
  const manifest = createManifest({});
  return {
    rootCwd: cwd,
    cwd,
    manifest,
    rootManifest: manifest,
    getManifest: () => undefined,
    pluginName,
    config: { config: null, entry: null, project: null },
    configFileDir: dirname(configFilePath),
    configFileName: basename(configFilePath),
    configFilePath,
    isResolvedConfigFile: false,
    isProduction: false,
    enabledPlugins: [pluginName],
    getInputsFromScripts: () => [],
    getScriptCommands: () => [],
  };
};
