import type { Plugin, ResolveConfig } from '../../types/config.ts';
import type { WireitConfig } from './types.ts';

// https://github.com/google/wireit

const title = 'Wireit';

const enablers = ['wireit'];

const config = ['package.json'];

const resolveConfig: ResolveConfig<WireitConfig> = (localConfig, options) => {
  const scripts = Object.values(localConfig).flatMap(({ command: script }) => (script ? [script] : []));

  const scriptDependencies = options.getInputsFromScripts(scripts);

  return scriptDependencies;
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
};

export default plugin;
