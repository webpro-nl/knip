import { registerHtmlEntryCompiler } from '../../compilers/html.ts';
import type { Args } from '../../types/args.ts';
import type { Plugin, RegisterVisitors, Resolve, ResolveFromAST } from '../../types/config.ts';
import { toEntryPath } from '../../util/input.ts';
import { resolveConfig } from '../vitest/index.ts';
import { configExtensions } from './config-env.ts';
import { getBabelInputs, getIndexHtmlInputs, getMdxInputs } from './helpers.ts';
import { createImportMetaGlobVisitor } from './visitors/importMetaGlob.ts';

// https://vitejs.dev/config/
// https://github.com/vitejs/vite/blob/v8.4.2/packages/vite/src/node/utils.ts#L1550-L1552

const title = 'Vite';

const enablers = ['vite', 'vitest', 'vite-plus'];

export const config = [`vite.config.{${configExtensions.map(ext => ext.slice(1)).join(',')}}`];

const resolveFromAST: ResolveFromAST = (program, options) => [
  ...getBabelInputs(program),
  ...getMdxInputs(program, options.configFileDir),
];

const registerVisitors: RegisterVisitors = ({ ctx, registerVisitor }) => {
  registerVisitor(createImportMetaGlobVisitor(ctx));
};

const resolve: Resolve = options => getIndexHtmlInputs(options.cwd);

const args: Args = {
  config: true,
  string: ['mode'],
  alias: { mode: ['m'] },
  passToConfig: true,
  resolveInputs: ({ _, ssr }, { cwd }) =>
    _[0] === 'build' && typeof ssr === 'string' && ssr ? [toEntryPath(ssr, { dir: cwd, production: true })] : [],
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
  resolveFromAST,
  resolve,
  registerCompilers: registerHtmlEntryCompiler,
  registerVisitors,
  args,
};

export default plugin;
