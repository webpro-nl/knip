import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { arrayify } from '../../util/array.ts';
import { type Input, toConfig, toModule, toDependency } from '../../util/input.ts';
import { isInternal } from '../../util/path.ts';
import { toCosmiconfig } from '../../util/plugin-config.ts';
import type { CommitLintConfig } from './types.ts';

// https://commitlint.js.org
// https://github.com/conventional-changelog/commitlint#config
// https://github.com/conventional-changelog/commitlint/blob/master/%40commitlint/load/src/utils/load-config.ts
// https://github.com/conventional-changelog/commitlint/blob/v21.3.0/%40commitlint/cli/src/cli.ts#L49-L121

const title = 'commitlint';

const enablers = ['@commitlint/cli'];

const config = [
  'package.json',
  'package.yaml',
  ...toCosmiconfig('commitlint', { additionalExtensions: ['cts', 'mts'] }),
];

const toExtendsSpecifier = (id: string) => {
  if (id.startsWith('@')) return id.includes('/') ? id : `${id}/commitlint-config`;
  return id.startsWith('commitlint-config-') ? id : `commitlint-config-${id}`;
};

const toPluginSpecifier = (id: string) => {
  if (!id.startsWith('@')) return id.startsWith('commitlint-plugin-') ? id : `commitlint-plugin-${id}`;
  const [scope, name] = id.split('/');
  if (!name) return `${scope}/commitlint-plugin`;
  if (name === 'commitlint-plugin' || name.startsWith('commitlint-plugin-')) return id;
  return id.replace('/', '/commitlint-plugin-');
};

const resolveConfig: ResolveConfig<CommitLintConfig> = async config => {
  const inputs: Input[] = [];
  const extendsConfigs: string[] = [];
  for (const id of config.extends ? [config.extends].flat() : []) {
    if (isInternal(id)) inputs.push(toConfig('commitlint', id));
    else extendsConfigs.push(toExtendsSpecifier(id));
  }
  const plugins: string[] = [];
  for (const id of config.plugins ? [config.plugins].flat() : []) {
    if (typeof id === 'string') plugins.push(toPluginSpecifier(id));
  }
  for (const id of [...extendsConfigs, ...plugins]) inputs.push(toDependency(id));
  const parserPreset = await config.parserPreset;
  const modules = config.formatter ? [config.formatter] : [];
  if (typeof parserPreset === 'string') modules.push(parserPreset);
  else if (parserPreset && typeof parserPreset === 'object' && parserPreset.path) modules.push(parserPreset.path);
  for (const id of modules) inputs.push(isInternal(id) ? toModule(id) : toDependency(id));
  return inputs;
};

const args: Args = {
  config: ['config'],
  alias: { config: ['g'], extends: ['x'], 'parser-preset': ['p'] },
  resolve: ['format', 'parser-preset'],
  // `$(npm root -g)/…` extends a globally installed config
  resolveInputs: parsed =>
    arrayify(parsed.extends)
      .filter(id => !id.startsWith('$'))
      .map(id => (isInternal(id) ? toConfig('commitlint', id) : toDependency(toExtendsSpecifier(id)))),
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
  args,
};

export default plugin;
