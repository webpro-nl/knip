import type { IsPluginEnabled, Plugin, ResolveConfig } from '../../types/config.ts';
import { isFile } from '../../util/fs.ts';
import { toModule, toDependency, toEntry } from '../../util/input.ts';
import { isInternal, join, toAbsolute } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';
import { extractFunctionsConfigProperty } from './helpers.ts';
import type { NetlifyConfig } from './types.ts';

// https://docs.netlify.com
// https://docs.netlify.com/functions/get-started/
// https://github.com/netlify/build/blob/dee2dd2fb2773192e3cf4a0c75edecf0a661eaed/packages/edge-bundler/node/finder.ts
// https://github.com/netlify/build/blob/d5f4f4b6b9dc08bb3b9641b0e547c46d9c045662/packages/build/src/plugins_core/build_command.js
// https://github.com/netlify/build/blob/804b1b322d51066412b0ecfc9858cd35aa8b516e/packages/config/src/context.ts

const title = 'Netlify';

const enablers = ['netlify-cli', /^@netlify\//];

const isEnabled: IsPluginEnabled = ({ cwd, dependencies }) =>
  hasDependency(dependencies, enablers) || isFile(cwd, 'netlify.toml');

const config = ['netlify.toml'];

const NETLIFY_FUNCTIONS_DIR = 'netlify/functions';
const NETLIFY_FUNCTIONS_EXTS = 'js,mjs,cjs,ts,tsx,mts,cts';
const NETLIFY_EDGE_FUNCTIONS_DIR = 'netlify/edge-functions';
const NETLIFY_EDGE_FUNCTIONS_EXTS = 'js,jsx,mjs,mts,ts,tsx';
const NETLIFY_SERVER_DIR = 'netlify/server';
const NETLIFY_SERVER_EXTS = 'js,mjs,ts,mts';

const SERVER_ENTRY = join(NETLIFY_SERVER_DIR, `index.{${NETLIFY_SERVER_EXTS}}`);

const toFunctionPatterns = (dir: string, extensions: string) => [
  join(dir, `*.{${extensions}}`),
  join(dir, `*/index.{${extensions}}`),
  // Picomatch backreference: matches `<dir>/<dir>.{ext}` without matching sibling files.
  join(dir, String.raw`(*)/\1.{${extensions}}`),
];

const production = [
  ...toFunctionPatterns(NETLIFY_FUNCTIONS_DIR, NETLIFY_FUNCTIONS_EXTS),
  ...toFunctionPatterns(NETLIFY_EDGE_FUNCTIONS_DIR, NETLIFY_EDGE_FUNCTIONS_EXTS),
  SERVER_ENTRY,
];

const normalizePath = (id: string) => id.replace(/^\/+/, '');

const normalizeBase = (base: string | undefined) =>
  (base ?? '')
    .replace(/^\/+/, '')
    .replace(/^\.\/+/, '')
    .replace(/\/+$/, '');

const toPluginInput = (id: string, dir: string) => {
  const specifier = id.startsWith('/') ? `.${id}` : id;
  return isInternal(specifier) ? toModule(specifier, { dir }) : toDependency(id, { dir });
};

const resolveConfig: ResolveConfig<NetlifyConfig> = async (localConfig, options) => {
  const toDir = (value: string | undefined) => {
    const base = normalizeBase(value);
    return base
      ? options.configFileDir.endsWith(`/${base}`)
        ? options.configFileDir
        : toAbsolute(base, options.rootCwd)
      : options.cwd;
  };
  const dir = toDir(localConfig.build?.base);
  const functionsDir = normalizePath(
    localConfig.functions?.directory ?? localConfig.build?.functions ?? NETLIFY_FUNCTIONS_DIR
  );
  const edgeDir = normalizePath(localConfig.build?.edge_functions ?? NETLIFY_EDGE_FUNCTIONS_DIR);
  const commands: [string | undefined, string][] = [
    [localConfig.build?.command, dir],
    [localConfig.dev?.command, dir],
  ];
  for (const context of Object.values(localConfig.context ?? {})) {
    commands.push([context.command, toDir(context.base ?? localConfig.build?.base)]);
  }
  const inputs = commands.flatMap(([script, cwd]) =>
    script
      ? options
          .getInputsFromScripts(script, { optionalBinaries: true, cwd })
          .map(input => ({ ...input, dir: input.dir ?? cwd }))
      : []
  );
  return [
    ...extractFunctionsConfigProperty(localConfig.functions || {}, 'included_files')
      .filter(file => !file.startsWith('!'))
      .map(file => toEntry(normalizePath(file), { production: true, dir })),
    ...toFunctionPatterns(functionsDir, NETLIFY_FUNCTIONS_EXTS).map(pattern =>
      toEntry(pattern, { production: true, dir })
    ),
    ...toFunctionPatterns(edgeDir, NETLIFY_EDGE_FUNCTIONS_EXTS).map(pattern =>
      toEntry(pattern, { production: true, dir })
    ),
    toEntry(SERVER_ENTRY, { production: true, dir }),
    ...(localConfig.server?.includedFiles ?? [])
      .filter(file => !file.startsWith('!'))
      .map(file => toEntry(normalizePath(file), { production: true, dir })),
    ...(localConfig.plugins ?? []).map(plugin => toPluginInput(plugin.package, dir)),
    ...extractFunctionsConfigProperty(localConfig.functions || {}, 'external_node_modules').map(id =>
      toDependency(id, { production: true, dir })
    ),
    ...inputs,
  ];
};

const note = 'This plugin is also enabled when a `netlify.toml` file is found.';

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
