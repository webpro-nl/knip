import type { Args } from '../../types/args.ts';
import type { IsPluginEnabled, Plugin, RegisterVisitors, Resolve, ResolveFromAST } from '../../types/config.ts';
import { findFileWithExtensions } from '../../util/fs.ts';
import { toEntryPath } from '../../util/input.ts';
import { join, toAbsolute } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';
import { resolveConfig } from '../vitest/index.ts';
import { configExtensions, getSsrEntrySpecifier } from './config-env.ts';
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

const resolve: Resolve = async options => {
  return getIndexHtmlEntries(options.cwd);
};

const args: Args = {
  config: true,
  string: ['mode'],
  alias: { mode: ['m'] },
  passToConfig: true,
  resolveInputs: (parsed, { cwd }) => {
    const ssr = getSsrEntrySpecifier(parsed);
    if (!ssr || parsed.config !== undefined) return [];
    if (findFileWithExtensions(join(cwd, 'vite.config'), configExtensions)) return [];
    return [toEntryPath(toAbsolute(ssr, cwd), { production: true })];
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
