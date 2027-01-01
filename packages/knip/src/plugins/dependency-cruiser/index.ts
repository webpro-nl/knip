import type { Plugin, ResolveFromAST } from '../../types/config.ts';
import { getStaticConfig } from '../../typescript/ast-helpers.ts';
import { arrayify } from '../../util/array.ts';
import { toConfig, toDependency } from '../../util/input.ts';
import type { DependencyCruiserConfig } from './types.ts';

// https://github.com/sverweij/dependency-cruiser
// https://github.com/sverweij/dependency-cruiser/blob/v18.9.1/src/cli/defaults.mjs
// https://github.com/sverweij/dependency-cruiser/blob/v18.9.1/doc/rules-reference.md#extends
// https://github.com/sverweij/dependency-cruiser/blob/v18.9.1/doc/options-reference.md#parser

const title = 'dependency-cruiser';

const enablers = ['dependency-cruiser'];

const config = ['.dependency-cruiser.{js,cjs,mjs,ts,cts,mts,json}'];

const resolveFromAST: ResolveFromAST = program => {
  const config: DependencyCruiserConfig | undefined = getStaticConfig(program, {
    extends: true,
    options: { parser: true },
  });
  if (!config) return { isLoadConfig: true };
  return { inputs: resolveConfig(config), isLoadConfig: false };
};

const resolveConfig = (localConfig: DependencyCruiserConfig) => {
  const inputs = arrayify(localConfig.extends).map(id => toConfig('dependency-cruiser', id));
  return localConfig.options?.parser === 'swc' ? [...inputs, toDependency('@swc/core')] : inputs;
};

const args = {
  binaries: ['depcruise', 'dependency-cruise', 'dependency-cruiser', 'depcruise-baseline'],
  config: true,
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveFromAST,
  resolveConfig,
  args,
};

export default plugin;
