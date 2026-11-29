import { readdirSync } from 'node:fs';
import type { IsPluginEnabled, Plugin, PluginOptions, Resolve, ResolveConfig } from '../../types/config.ts';
import { isFile } from '../../util/fs.ts';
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

const toEntryNegations = (dir: string, extensions: Set<string>, entryDir: string): Input[] => {
  const negations: Input[] = [];

  for (const item of readDir(dir)) {
    if (!item.isDirectory()) continue;

    const subdir = join(dir, item.name);

    for (const child of readDir(subdir)) {
      const extension = extname(child.name);
      if (!child.isFile() || !extensions.has(extension)) continue;
      const name = basename(child.name, extension);
      if (name !== 'index' && name !== item.name) {
        negations.push(toEntry(`!${join(subdir, child.name)}`, { production: true, dir: entryDir }));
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

const normalizePath = (id: string) => id.replace(/^\/+/, '');

const normalizeBase = (base: string | undefined) => normalizePath(base ?? '');

const toPluginInput = (id: string, dir: string) => {
  const specifier = id.startsWith('/') ? `.${id}` : id;
  return isInternal(specifier) ? toModule(specifier, { dir }) : toDependency(id, { dir });
};

const hasConfig = async (options: PluginOptions) => {
  const patterns = options.config.config ?? ['netlify.toml'];
  return (await _glob({ cwd: options.cwd, patterns, gitignore: false })).length > 0;
};

const resolve: Resolve = async options => {
  if (options.config.entry || (await hasConfig(options))) return [];
  const dir = options.cwd;
  return [
    ...toEntryNegations(toAbsolute(NETLIFY_FUNCTIONS_DIR, dir), FUNCTION_EXTENSIONS, dir),
    ...toEntryNegations(toAbsolute(NETLIFY_EDGE_FUNCTIONS_DIR, dir), EDGE_FUNCTION_EXTENSIONS, dir),
  ];
};

const resolveConfig: ResolveConfig<NetlifyConfig> = async (localConfig, options) => {
  const base = normalizeBase(localConfig.build?.base);
  const dir = base ? toAbsolute(base, options.rootCwd) : options.cwd;
  const functionsDir = normalizePath(localConfig.functions?.directory ?? NETLIFY_FUNCTIONS_DIR);
  const edgeDir = normalizePath(localConfig.build?.edge_functions ?? NETLIFY_EDGE_FUNCTIONS_DIR);
  const inputs = [localConfig.build?.command, localConfig.dev?.command].flatMap(script =>
    script
      ? options
          .getInputsFromScripts(script, { optionalBinaries: true, cwd: dir })
          .map(input => ({ ...input, dir: input.dir ?? dir }))
      : []
  );
  return [
    ...extractFunctionsConfigProperty(localConfig.functions || {}, 'included_files')
      .filter(file => !file.startsWith('!'))
      .map(file => toEntry(normalizePath(file), { production: true, dir })),
    ...toFunctionsPatterns(functionsDir).map(pattern => toEntry(pattern, { production: true, dir })),
    ...toEdgeFunctionPatterns(edgeDir).map(pattern => toEntry(pattern, { production: true, dir })),
    toEntry(SERVER_ENTRY, { production: true, dir }),
    ...(localConfig.server?.includedFiles ?? [])
      .filter(file => !file.startsWith('!'))
      .map(file => toEntry(normalizePath(file), { production: true, dir })),
    ...toEntryNegations(toAbsolute(functionsDir, dir), FUNCTION_EXTENSIONS, dir),
    ...toEntryNegations(toAbsolute(edgeDir, dir), EDGE_FUNCTION_EXTENSIONS, dir),
    ...(localConfig.plugins ?? []).map(plugin => toPluginInput(plugin.package, dir)),
    ...extractFunctionsConfigProperty(localConfig.functions || {}, 'external_node_modules').map(id =>
      toDependency(id, { production: true, dir })
    ),
    ...inputs,
  ];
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
