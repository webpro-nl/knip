import { readdirSync } from 'node:fs';
import type { IsPluginEnabled, Plugin, PluginOptions, Resolve, ResolveConfig } from '../../types/config.ts';
import { _glob } from '../../util/glob.ts';
import { type Input, toModule, toDependency, toEntry } from '../../util/input.ts';
import { basename, extname, isInternal, join, toAbsolute } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';
import { extractFunctionsConfigProperty } from './helpers.ts';
import type { NetlifyConfig } from './types.ts';

// https://docs.netlify.com
// https://docs.netlify.com/functions/get-started/
// https://github.com/netlify/build/blob/dee2dd2fb2773192e3cf4a0c75edecf0a661eaed/packages/edge-bundler/node/finder.ts
// https://github.com/netlify/build/blob/d5f4f4b6b9dc08bb3b9641b0e547c46d9c045662/packages/build/src/plugins_core/build_command.js

const title = 'Netlify';

const enablers = [/^@netlify\/plugin-/, 'netlify-cli', '@netlify/functions', '@netlify/edge-functions'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['netlify.toml'];

const NETLIFY_FUNCTIONS_DIR = 'netlify/functions';
const NETLIFY_FUNCTIONS_EXTS = 'js,mjs,cjs,ts,tsx,mts,cts';
const NETLIFY_EDGE_FUNCTIONS_DIR = 'netlify/edge-functions';
const NETLIFY_EDGE_FUNCTIONS_EXTS = 'js,jsx,mjs,mts,ts,tsx';
const NETLIFY_SERVER_DIR = 'netlify/server';
const NETLIFY_SERVER_EXTS = 'js,mjs,ts,mts';

const FUNCTION_EXTENSIONS = new Set(NETLIFY_FUNCTIONS_EXTS.split(',').map(ext => `.${ext}`));
const EDGE_FUNCTION_EXTENSIONS = new Set(NETLIFY_EDGE_FUNCTIONS_EXTS.split(',').map(ext => `.${ext}`));

const SERVER_ENTRY = join(NETLIFY_SERVER_DIR, `index.{${NETLIFY_SERVER_EXTS}}`);

const toFunctionsPatterns = (dir: string) => [
  join(dir, `*.{${NETLIFY_FUNCTIONS_EXTS}}`),
  join(dir, `*/*.{${NETLIFY_FUNCTIONS_EXTS}}`),
];

const toEdgeFunctionPatterns = (dir: string) => [
  join(dir, `*.{${NETLIFY_EDGE_FUNCTIONS_EXTS}}`),
  join(dir, `*/*.{${NETLIFY_EDGE_FUNCTIONS_EXTS}}`),
];

const readDir = (dir: string) => {
  try {
    return readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
};

const toEntryNegations = (dir: string, extensions: Set<string>): Input[] => {
  const negations: Input[] = [];

  for (const item of readDir(dir)) {
    if (!item.isDirectory()) continue;

    const subdir = join(dir, item.name);

    for (const child of readDir(subdir)) {
      const extension = extname(child.name);
      if (!child.isFile() || !extensions.has(extension)) continue;
      const name = basename(child.name, extension);
      if (name !== 'index' && name !== item.name) {
        negations.push(toEntry(`!${join(subdir, child.name)}`, { production: true }));
      }
    }
  }

  return negations;
};

const production = [
  ...toFunctionsPatterns(NETLIFY_FUNCTIONS_DIR),
  ...toEdgeFunctionPatterns(NETLIFY_EDGE_FUNCTIONS_DIR),
  SERVER_ENTRY,
];

const toPluginInput = (id: string) => {
  const specifier = id.startsWith('/') ? `.${id}` : id;
  return isInternal(specifier) ? toModule(specifier) : toDependency(id);
};

const hasConfig = async (options: PluginOptions) => {
  const patterns = options.config.config ?? ['netlify.toml'];
  return (await _glob({ cwd: options.cwd, patterns, gitignore: false })).length > 0;
};

const resolve: Resolve = async options => {
  if (options.config.entry || (await hasConfig(options))) return [];
  const dir = options.cwd;
  return [
    ...toEntryNegations(toAbsolute(NETLIFY_FUNCTIONS_DIR, dir), FUNCTION_EXTENSIONS),
    ...toEntryNegations(toAbsolute(NETLIFY_EDGE_FUNCTIONS_DIR, dir), EDGE_FUNCTION_EXTENSIONS),
  ];
};

const resolveConfig: ResolveConfig<NetlifyConfig> = async (localConfig, options) => {
  const command = localConfig.build?.command;
  const functionsDir = localConfig.functions?.directory ?? NETLIFY_FUNCTIONS_DIR;
  const edgeDir = localConfig.build?.edge_functions ?? NETLIFY_EDGE_FUNCTIONS_DIR;
  const inputs = command ? options.getInputsFromScripts(command, { optionalBinaries: true }) : [];
  return [
    ...extractFunctionsConfigProperty(localConfig.functions || {}, 'included_files'),
    ...toFunctionsPatterns(functionsDir),
    ...toEdgeFunctionPatterns(edgeDir),
    SERVER_ENTRY,
    ...(localConfig.server?.includedFiles ?? []),
  ]
    .filter(file => !file.startsWith('!'))
    .map(id => toEntry(id, { production: true }))
    .concat([
      ...toEntryNegations(toAbsolute(functionsDir, options.cwd), FUNCTION_EXTENSIONS),
      ...toEntryNegations(toAbsolute(edgeDir, options.cwd), EDGE_FUNCTION_EXTENSIONS),
      ...(localConfig?.plugins?.map(plugin => plugin.package) ?? []).map(toPluginInput),
      ...extractFunctionsConfigProperty(localConfig.functions || {}, 'external_node_modules').map(id =>
        toDependency(id, { production: true })
      ),
      ...inputs,
    ]);
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  production,
  resolveConfig,
  resolve,
};

export default plugin;
