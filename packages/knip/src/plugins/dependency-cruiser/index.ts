import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { arrayify } from '../../util/array.ts';
import { toConfig, toDependency } from '../../util/input.ts';
import type { DependencyCruiserConfig } from './types.ts';

// https://github.com/sverweij/dependency-cruiser
// https://github.com/sverweij/dependency-cruiser/blob/v18.9.1/doc/rules-reference.md#extends
// https://github.com/sverweij/dependency-cruiser/blob/v18.9.1/doc/options-reference.md#parser

const title = 'dependency-cruiser';

const enablers = ['dependency-cruiser'];

const config = ['.dependency-cruiser.{js,cjs,mjs,json}'];

const resolveConfig: ResolveConfig<DependencyCruiserConfig> = localConfig => {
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
  resolveConfig,
  args,
};

export default plugin;
