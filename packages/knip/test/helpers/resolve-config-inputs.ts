import { readFileSync } from 'node:fs';
import { Plugins } from '../../src/plugins/index.ts';
import type { Plugin } from '../../src/types/config.ts';
import type { PluginName } from '../../src/types/PluginNames.ts';
import { _parseFile } from '../../src/typescript/ast-nodes.ts';
import { loadConfigForPlugin } from '../../src/util/plugin.ts';
import { createPluginOptions } from './plugin-options.ts';

const readFile = (filePath: string) => readFileSync(filePath, 'utf8');

/** What a plugin resolves from one config file: once from its AST, once from the loaded config */
export const resolveConfigInputs = async (pluginName: PluginName, cwd: string, configFilePath: string) => {
  const plugin: Plugin = Plugins[pluginName];
  const options = createPluginOptions(pluginName, cwd, configFilePath);
  const { program } = _parseFile(configFilePath, readFile(configFilePath));
  const fromAST = plugin.resolveFromAST?.(program, { ...options, readFile });
  const config = await loadConfigForPlugin(configFilePath, plugin, options, pluginName);
  const fromLoad = await plugin.resolveConfig?.(config, options);
  return { fromAST, fromLoad };
};
