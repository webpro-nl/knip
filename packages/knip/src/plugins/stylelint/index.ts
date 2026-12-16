import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { type Input, toConfig, toModule } from '../../util/input.ts';
import { toCosmiconfig } from '../../util/plugin-config.ts';
import { getSpecifiers } from '../../util/plugin.ts';
import type { StyleLintConfig } from './types.ts';

// https://stylelint.io/user-guide/configure/
// https://github.com/stylelint/stylelint/blob/17.16.0/lib/augmentConfig.mjs#L240-L288

const title = 'Stylelint';

const enablers = ['stylelint'];

const config = ['package.json', ...toCosmiconfig('stylelint')];

const resolveConfig: ResolveConfig<StyleLintConfig> = async (config, options) => {
  const inputs: Input[] = [];
  const extend = Array.isArray(config.extends) ? config.extends : config.extends ? [config.extends] : [];
  for (const id of extend) {
    if (typeof id === 'string') inputs.push(toModule(id), toConfig('stylelint', id));
    else for (const x of await resolveConfig(id, options)) inputs.push(x);
  }
  for (const plugin of [config.plugins ?? []].flat()) if (typeof plugin === 'string') inputs.push(toModule(plugin));
  for (const processor of getSpecifiers([config.processors ?? []].flat())) inputs.push(toModule(processor));
  if (typeof config.customSyntax === 'string') inputs.push(toModule(config.customSyntax));
  for (const override of config.overrides ?? []) {
    for (const input of await resolveConfig(override, options)) inputs.push(input);
  }
  return inputs;
};

const args: Args = {
  alias: { 'custom-formatter': ['customFormatter'], 'custom-syntax': ['customSyntax'] },
  config: true,
  resolve: ['custom-formatter', 'custom-syntax'],
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  args,
  resolveConfig,
};

export default plugin;
