import type { IsPluginEnabled, Plugin, ResolveConfig } from '../../types/config.ts';
import type { Input } from '../../util/input.ts';
import { toDependency, toEntry } from '../../util/input.ts';
import { join } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';
import type { WxtConfig } from './types.ts';

// https://wxt.dev/guide/essentials/entrypoints.html

const title = 'WXT';

const enablers = ['wxt'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['wxt.config.{js,cjs,mjs,ts,cts,mts}'];

const production = ['entrypoints/**/*', 'app.config.{js,ts}'];

const resolveConfig: ResolveConfig<WxtConfig> = async localConfig => {
  const inputs: Input[] = [];

  const srcDir = localConfig?.srcDir ?? '.';
  const entrypointsDir = localConfig?.entrypointsDir ?? 'entrypoints';
  inputs.push(toEntry(join(srcDir, entrypointsDir, '**/*'), { production: true }));
  inputs.push(toEntry(join(srcDir, 'app.config.{js,ts}'), { production: true }));

  for (const id of localConfig?.modules ?? []) {
    if (typeof id === 'string') inputs.push(toDependency(id));
  }

  return inputs;
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  production,
  resolveConfig,
};

export default plugin;
