import type { Program } from 'oxc-parser';
import type { Plugin, ResolveFromAST } from '../../types/config.ts';
import {
  addNamedImportLocals,
  findImportedCalls,
  findProperty,
  getStaticConfig,
  resolveObjectArg,
} from '../../typescript/ast-helpers.ts';
import { getStringValue } from '../../typescript/ast-nodes.ts';
import { type Input, toDependency, toEntry, toEntryPath } from '../../util/input.ts';
import type { SanityCliConfig } from './types.ts';

// https://www.sanity.io/docs/configuration
// https://www.sanity.io/docs/cli-reference/cli-config
// https://github.com/sanity-io/cli/blob/dfcaef09637bb5e926b1bd271856e4bc2a2a1d92/packages/@sanity/cli-core/src/config/cli/getCliConfig.ts#L64-L78
// https://github.com/sanity-io/cli/blob/dfcaef09637bb5e926b1bd271856e4bc2a2a1d92/packages/@sanity/cli-build/src/actions/build/writeSanityRuntime.ts#L173-L176
// https://www.sanity.io/docs/help/react-compiler

const title = 'Sanity';

const enablers = ['sanity'];

const config = ['sanity.cli.{ts,js}'];

const entry = ['sanity.blueprint.{ts,js,json}'];

const production = ['sanity.config.{js,jsx,ts,tsx}'];

const defineCliConfig = { module: 'sanity/cli', name: 'defineCliConfig' };

const getDefineApplicationEntry = (program: Program) => {
  const names = new Set<string>();
  addNamedImportLocals(names, program, 'sanity/cli', ['defineApplication']);
  for (const call of findImportedCalls(program, 'sanity/cli')) {
    if (call.callee.type === 'Identifier' && names.has(call.callee.name))
      return getStringValue(findProperty(resolveObjectArg(call.arguments[0]), 'entry'));
  }
};

const getReactCompiler = (program: Program) => {
  const config: SanityCliConfig | undefined = getStaticConfig(
    program,
    { reactCompiler: { transform: true } },
    defineCliConfig
  );
  return config?.reactCompiler;
};

const resolveFromAST: ResolveFromAST = (program, options) => {
  const inputs: Input[] = [];
  if (!options.config.entry) {
    for (const id of entry) inputs.push(toEntry(id));
    for (const id of production) inputs.push(toEntry(id, { production: true }));
  }
  const config: SanityCliConfig | undefined = getStaticConfig(program, { app: { entry: true } }, defineCliConfig);
  if (config?.app) inputs.push(toEntryPath(config.app.entry ?? './src/App', { production: true }));
  else if (!config) {
    const appEntry = getDefineApplicationEntry(program);
    if (appEntry) inputs.push(toEntryPath(appEntry, { production: true }));
  }
  const reactCompiler = getReactCompiler(program);
  if (reactCompiler) {
    const isOxc = reactCompiler !== true && reactCompiler.transform === 'oxc';
    inputs.push(toDependency(isOxc ? 'oxc-transform-react' : 'babel-plugin-react-compiler'));
  }
  return inputs;
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  entry,
  production,
  resolveFromAST,
};

export default plugin;
