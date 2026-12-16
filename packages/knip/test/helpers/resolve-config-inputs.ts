import { readFileSync } from 'node:fs';
import { Plugins } from '../../src/plugins/index.ts';
import type { Plugin, PluginOptions } from '../../src/types/config.ts';
import type { PluginName } from '../../src/types/PluginNames.ts';
import { _parseFile } from '../../src/typescript/ast-nodes.ts';
import { createManifest } from '../../src/util/package-json.ts';
import { basename, dirname } from '../../src/util/path.ts';
import { loadConfigForPlugin } from '../../src/util/plugin.ts';

const readFile = (filePath: string) => readFileSync(filePath, 'utf8');

/** What a plugin resolves from one config file: once from its AST, once from the loaded config */
export const resolveConfigInputs = async (pluginName: PluginName, cwd: string, configFilePath: string) => {
  const plugin: Plugin = Plugins[pluginName];
  const manifest = createManifest({});
  const options: PluginOptions = {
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
  const { program } = _parseFile(configFilePath, readFile(configFilePath));
  const fromAST = plugin.resolveFromAST?.(program, { ...options, readFile });
  const config = await loadConfigForPlugin(configFilePath, plugin, options, pluginName);
  const fromLoad = await plugin.resolveConfig?.(config, options);
  return { fromAST, fromLoad };
};
