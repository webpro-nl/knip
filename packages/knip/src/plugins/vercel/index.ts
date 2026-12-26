import type { IsPluginEnabled, Plugin, ResolveConfig } from '../../types/config.ts';
import { isFile } from '../../util/fs.ts';
import { type Input, toEntry } from '../../util/input.ts';
import { join } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';

// https://vercel.com/docs/project-configuration
// https://vercel.com/docs/functions/runtimes/node-js
// https://vercel.com/docs/services/config-reference
// https://github.com/vercel/vercel/blob/84878e532142f0ac584953695658b324eb9e5b80/packages/fs-detectors/src/detect-builders.ts#L249-L263
// https://github.com/vercel/vercel/blob/84878e532142f0ac584953695658b324eb9e5b80/packages/fs-detectors/src/detect-builders.ts#L571-L594
// https://github.com/vercel/vercel/blob/84878e532142f0ac584953695658b324eb9e5b80/packages/fs-detectors/src/detect-builders.ts#L804-L812
// https://github.com/vercel/vercel/blob/155eacfa16840e68ae54bc50ee72fc8e16733857/internals/cli-builder-integration/src/do-build.ts#L663-L670
// https://github.com/vercel/vercel/blob/155eacfa16840e68ae54bc50ee72fc8e16733857/packages/static-build/src/index.ts#L575-L581
// https://github.com/vercel/vercel/blob/155eacfa16840e68ae54bc50ee72fc8e16733857/packages/static-build/src/index.ts#L643-L648
// https://github.com/vercel/vercel/blob/155eacfa16840e68ae54bc50ee72fc8e16733857/packages/cli/src/util/config/constants.ts#L1-L7
// https://github.com/vercel/vercel/blob/155eacfa16840e68ae54bc50ee72fc8e16733857/packages/cli/src/util/compile-vercel-config.ts#L330
// https://github.com/vercel/vercel/blob/1171826449869b98c484b5932583f70cace3f924/internals/cli-builder-integration/src/detect-builders-with-services.ts#L72-L77
// https://github.com/vercel/vercel/blob/1171826449869b98c484b5932583f70cace3f924/packages/fs-detectors/src/services/resolve-v2.ts#L651-L655

const title = 'Vercel';

const enablers = ['@vercel/config', '@vercel/node', 'vercel'];

const config = ['vercel.json', 'vercel.toml', 'vercel.{js,mjs,cjs,ts,mts}'];

const isEnabled: IsPluginEnabled = ({ cwd, dependencies }) =>
  hasDependency(dependencies, enablers) || isFile(cwd, 'vercel.json') || isFile(cwd, 'vercel.toml');

// Vercel deploys each file in `api` as a function, except declaration files and paths with a `_` or `.` segment
const functions = ['api/**/*.{js,mjs,ts,tsx}', '!api/**/{_,.}*', '!api/**/{_,.}*/**', '!api/**/*.d.ts'];

// Routing Middleware outside Next.js
const middleware = 'middleware.{js,ts}';

const production = [...functions, middleware];

// The framework presets with `ignoreRuntimes: ['@vercel/node']` in @vercel/frameworks@3.35.1
const frameworksWithoutApi = new Set(['bun', 'node', 'react-router', 'redwoodjs', 'remix', 'storybook']);

type VercelConfig = {
  builds?: { src?: string; use: string }[];
  framework?: string | null;
  proxy?: { entrypoint?: string };
  services?: Record<string, { root: string; entrypoint?: string }>;
  buildCommand?: string | null;
  devCommand?: string | null;
  installCommand?: string | null;
  ignoreCommand?: string | null;
  functions?: Record<string, { includeFiles?: string }>;
};

// With a non-empty `builds` or `services`, Vercel doesn't detect the functions in `api` and deploys only what those list
const resolveConfig: ResolveConfig<VercelConfig | { config: VercelConfig }> = (exported, options) => {
  const localConfig = 'config' in exported ? exported.config : exported;
  const inputs: Input[] = [];
  const toScriptInputs = (script: string | null | undefined, optionalBinaries = false) =>
    script ? options.getInputsFromScripts(script, { optionalBinaries }) : [];
  inputs.push(...toScriptInputs(localConfig.ignoreCommand, true));
  if (localConfig.builds?.length) {
    for (const build of localConfig.builds) {
      if (build.src && !build.use.startsWith('@vercel/static')) inputs.push(toEntry(build.src, { production: true }));
    }
    return inputs;
  }
  // Vercel runs the build and dev commands with `node_modules/.bin` in the `PATH`, the install command without
  inputs.push(...toScriptInputs(localConfig.installCommand, true));
  for (const script of [localConfig.buildCommand, localConfig.devCommand]) inputs.push(...toScriptInputs(script));
  const proxy = localConfig.proxy?.entrypoint;
  if (proxy) inputs.push(toEntry(proxy, { production: true }));
  const services = Object.values(localConfig.services ?? {});
  if (services.length > 0) {
    for (const { root, entrypoint } of services) {
      if (entrypoint) inputs.push(toEntry(join(root, entrypoint), { production: true }));
    }
    return inputs;
  }
  const framework = localConfig.framework ?? '';
  if (!frameworksWithoutApi.has(framework)) for (const id of functions) inputs.push(toEntry(id, { production: true }));
  if (!proxy && framework !== 'storybook') inputs.push(toEntry(middleware, { production: true }));
  const functionsConfig = localConfig.functions ?? {};
  for (const pattern in functionsConfig) {
    const includeFiles = functionsConfig[pattern].includeFiles;
    if (includeFiles) inputs.push(toEntry(includeFiles, { production: true }));
  }
  return inputs;
};

const note = 'This plugin is also enabled when a `vercel.json` or `vercel.toml` file is found.';

/** @public */
export const docs = { note };

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  production,
  resolveConfig,
};

export default plugin;
