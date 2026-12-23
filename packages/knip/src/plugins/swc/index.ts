import type { Args } from '../../types/args.ts';
import type { ParseConfig, Plugin, ResolveConfig } from '../../types/config.ts';
import { compact } from '../../util/array.ts';
import { parseJSONC } from '../../util/fs.ts';
import { type Input, toModule, toDependency } from '../../util/input.ts';
import { isInternal } from '../../util/path.ts';
import type { SWCConfig } from './types.ts';

// https://swc.rs/
// https://swc.rs/docs/configuration/swcrc
// https://github.com/swc-project/pkgs/blob/b81b75001bdd4f6d6a2adc8fa39af444e9240b96/packages/cli/src/swc/options.ts#L36
// https://github.com/swc-project/swc/blob/v1.16.21/crates/swc_cli_impl/src/commands/compile.rs#L43-L45
// https://github.com/swc-project/swc/blob/v1.16.21/crates/swc/src/lib.rs#L1407-L1456
// https://github.com/swc-project/swc/blob/v1.16.21/crates/swc/src/config/mod.rs#L1115-L1122

const title = 'SWC';

const enablers = ['@swc/core'];

const config: string[] = ['.swcrc'];

const parseConfig: ParseConfig = source => parseJSONC('.swcrc', source);

const resolveConfig: ResolveConfig<SWCConfig | SWCConfig[]> = async (config, options) => {
  const plugins: string[] = [];
  const inputs: Input[] = [];
  for (const item of [config].flat()) {
    for (const [id] of item?.jsc?.experimental?.plugins ?? []) plugins.push(id);
    if (item?.jsc?.externalHelpers) inputs.push(toDependency('@swc/helpers', { dir: options.cwd, production: true }));
  }
  for (const id of compact(plugins))
    inputs.push(isInternal(id) ? toModule(id, { dir: options.cwd }) : toDependency(id, { dir: options.cwd }));
  return inputs;
};

const args: Args = {
  binaries: ['swc', 'swcx'],
  config: ['config-file'],
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  parseConfig,
  resolveConfig,
  args,
};

export default plugin;
