import type { Args } from '../../types/args.ts';
import type { IsPluginEnabled, Plugin, RegisterVisitors, Resolve, ResolveFromAST } from '../../types/config.ts';
import { findFileWithExtensions } from '../../util/fs.ts';
import { toConfig, toEntryPath } from '../../util/input.ts';
import { join, toAbsolute } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';
import { resolveConfig } from '../vitest/index.ts';
import { configExtensions, getCliRootArg, getCliSsrEntries } from './config-env.ts';
import { getBabelInputs, getIndexHtmlEntries, getMdxInputs } from './helpers.ts';
import { createImportMetaGlobVisitor } from './visitors/importMetaGlob.ts';

// https://vitejs.dev/config/

const title = 'Vite';

const enablers = ['vite', 'vitest', 'vite-plus'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

export const config = [`vite.config.{${configExtensions.map(ext => ext.slice(1)).join(',')}}`];

const resolveFromAST: ResolveFromAST = (program, options) => [
  ...getBabelInputs(program),
  ...getMdxInputs(program, options.configFileDir),
];

const registerVisitors: RegisterVisitors = ({ ctx, registerVisitor }) => {
  registerVisitor(createImportMetaGlobVisitor(ctx));
};

const resolve: Resolve = async options => [
  ...(await getIndexHtmlEntries(options.cwd)),
  ...(await getCliSsrEntries(options)).map(src => toEntryPath(src, { production: true })),
];

const args: Args = {
  config: true,
  string: ['mode'],
  alias: { mode: ['m'] },
  passToConfig: true,
  resolveInputs: (parsed, { cwd }) => {
    if (parsed.config !== undefined || parsed.help || parsed.version) return [];
    const target = getCliRootArg(parsed);
    if (!target) return [];
    const configFile = findFileWithExtensions(join(toAbsolute(target, cwd), 'vite.config'), configExtensions);
    return configFile ? [toConfig('vite', configFile)] : [];
  },
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  resolveConfig,
  resolveFromAST,
  resolve,
  registerVisitors,
  args,
};

export default plugin;
