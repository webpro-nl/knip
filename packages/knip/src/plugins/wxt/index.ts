import { registerHtmlEntryCompiler } from '../../compilers/html.ts';
import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import type { Input } from '../../util/input.ts';
import { toDependency, toEntry } from '../../util/input.ts';
import { join, toAbsolute, toPosix } from '../../util/path.ts';
import { toRootAlias } from '../vite/helpers.ts';
import type { WxtConfig } from './types.ts';

// https://wxt.dev/guide/essentials/entrypoints.html
// https://github.com/wxt-dev/wxt/blob/36bd921e526cbe041e00e390c36b7060c1404ae9/packages/wxt/src/cli/commands.ts

const title = 'WXT';

const enablers = ['wxt'];

const config = ['wxt.config.{js,cjs,mjs,ts,cts,mts}'];

const appConfig = 'app.config.ts';

const entrypointPattern = '{*,*/index}.*';
const production = [`entrypoints/${entrypointPattern}`, appConfig];

const resolveConfig: ResolveConfig<WxtConfig> = async (localConfig, { cwd }) => {
  const inputs: Input[] = [];

  const root = toAbsolute(toPosix(localConfig?.root ?? '.'), cwd);
  const srcDir = toAbsolute(toPosix(localConfig?.srcDir ?? '.'), root);
  const entrypointsDir = toAbsolute(toPosix(localConfig?.entrypointsDir ?? 'entrypoints'), srcDir);
  inputs.push(toEntry(join(entrypointsDir, entrypointPattern), { production: true }));
  inputs.push(toEntry(join(srcDir, appConfig), { production: true }));
  inputs.push(toRootAlias(root, toPosix(localConfig?.publicDir ?? 'public')));

  for (const id of localConfig?.modules ?? []) {
    if (typeof id === 'string') inputs.push(toDependency(id));
  }

  return inputs;
};

const args: Args = {
  config: true,
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  production,
  resolveConfig,
  registerCompilers: registerHtmlEntryCompiler,
  args,
};

export default plugin;
