import type { IsPluginEnabled, Plugin, ResolveConfig } from '../../types/config.ts';
import type { Input } from '../../util/input.ts';
import { toDependency, toEntry } from '../../util/input.ts';
import { join, toAbsolute, toPosix } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';
import type { WxtConfig } from './types.ts';

// https://wxt.dev/guide/essentials/entrypoints.html

const title = 'WXT';

const enablers = ['wxt'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['wxt.config.{js,cjs,mjs,ts,cts,mts}'];

const appConfig = 'app.config.ts';

const production = ['entrypoints/**/*', appConfig];

const resolveConfig: ResolveConfig<WxtConfig> = async (localConfig, { cwd }) => {
  const inputs: Input[] = [];

  const srcDir = toAbsolute(toPosix(localConfig?.srcDir ?? '.'), cwd);
  const entrypointsDir = toAbsolute(toPosix(localConfig?.entrypointsDir ?? 'entrypoints'), srcDir);
  inputs.push(toEntry(join(entrypointsDir, '**/*'), { production: true }));
  inputs.push(toEntry(join(srcDir, appConfig), { production: true }));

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
