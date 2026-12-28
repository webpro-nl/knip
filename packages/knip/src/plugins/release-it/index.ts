import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { arrayify } from '../../util/array.ts';
import { type Input, toConfig, toDependency, toModule } from '../../util/input.ts';
import { isInternal } from '../../util/path.ts';
import type { ReleaseItConfig } from './types.ts';

// https://github.com/release-it/release-it/blob/master/docs/plugins.md#using-a-plugin
// Loads `.release-it` with c12, which accepts any of its supported extensions
// https://github.com/release-it/release-it/blob/main/lib/config.js
// https://github.com/release-it/release-it/blob/21.1.2/lib/args.js#L3-L4
// https://github.com/unjs/c12/blob/v3.3.4/README.md#extending-configuration

const title = 'Release It!';

const enablers = ['release-it'];

const config = ['.release-it.{json,jsonc,json5,js,mjs,cjs,ts,mts,cts,yml,yaml,toml}', 'package.json'];

const resolveConfig: ResolveConfig<ReleaseItConfig> = (config, options) => {
  const extend: Input[] = [];
  for (const id of arrayify(config.extends)) {
    if (isInternal(id)) extend.push(toConfig('release-it', id, { containingFilePath: options.configFilePath }));
    else if (!id.includes(':')) extend.push(toDependency(id));
  }
  const plugins = config.plugins ? Object.keys(config.plugins) : [];
  const scripts = config.hooks ? Object.values(config.hooks).flat() : [];
  if (typeof config.git?.changelog === 'string') {
    scripts.push(config.git.changelog);
  }
  if (typeof config.github?.releaseNotes === 'string') {
    scripts.push(config.github.releaseNotes);
  }
  if (typeof config.gitlab?.releaseNotes === 'string') {
    scripts.push(config.gitlab.releaseNotes);
  }
  // Hooks run in the working directory, not the config file's
  const inputs = options.getInputsFromScripts(scripts).map(input => ({ ...input, dir: input.dir ?? options.cwd }));

  return [
    ...extend,
    ...plugins.map(id => (isInternal(id) ? toModule(id, { dir: options.cwd }) : toDependency(id))),
    ...inputs,
  ];
};

const args: Args = {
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
