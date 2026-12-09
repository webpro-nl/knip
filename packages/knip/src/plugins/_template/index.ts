import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { toModule } from '../../util/input.ts';
import type { PluginConfig } from './types.ts';

// link to __PLUGIN_NAME__ docs

const title = '__PLUGIN_NAME__';

const enablers = ['__PLUGIN_NAME__'];

const config: string[] = [];

const entry: string[] = [];

const production: string[] = [];

const resolveConfig: ResolveConfig<PluginConfig> = async config => {
  const inputs = config?.plugins ?? [];
  return Array.from(inputs, id => toModule(id));
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  entry,
  production,
  resolveConfig,
};

export default plugin;
