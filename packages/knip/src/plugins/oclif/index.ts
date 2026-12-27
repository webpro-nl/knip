import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { type Input, toDependency, toEntry } from '../../util/input.ts';
import { join } from '../../util/path.ts';
import type { OclifConfig } from './types.ts';

// https://oclif.io/docs/configuring_your_cli

const title = 'oclif';

const enablers = ['oclif', '@oclif/core'];

const config = ['package.json'];

const production = ['{,src/}commands/**/*.{js,mjs,cjs,jsx,ts,tsx,mts,cts}'];

// Assumes the oclif generate layout: the source of a dist/ or lib/ path is in src/.
// Misses files in other build directories (e.g. build/) and in rootDir "." layouts (dist/src/...).
// A lookup through tsconfig outDir and rootDir would find some of those.
const toSourcePath = (id: string) =>
  id
    .replace(/^\.\//, '')
    .replace(/^(dist|lib)\//, 'src/')
    .replace(/\.[cm]?js$/, '');

const resolveConfig: ResolveConfig<OclifConfig> = async (config, options) => {
  if (!config) return [];
  const inputs: Input[] = production.map(id => toEntry(id, { production: true }));
  const commands = typeof config.commands === 'string' ? { target: config.commands } : config.commands;
  if (commands?.target) {
    const isFile = commands.strategy === 'explicit' || commands.strategy === 'single';
    const path = `${toSourcePath(commands.target)}${isFile ? '' : '/**/*'}.{js,mjs,cjs,jsx,ts,tsx,mts,cts}`;
    inputs.push(toEntry(join(options.configFileDir, path), { production: true }));
  }
  for (const id of config.plugins ?? []) inputs.push(toDependency(id, { production: true }));
  for (const id of config.devPlugins ?? []) inputs.push(toDependency(id));
  for (const target of [config.helpClass, ...Object.values(config.hooks ?? {}).flat()]) {
    const id = typeof target === 'string' ? target : target?.target;
    if (typeof id !== 'string') continue;
    inputs.push(
      toEntry(join(options.configFileDir, `${toSourcePath(id)}.{js,mjs,cjs,ts,mts,cts}`), { production: true })
    );
  }
  return inputs;
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  production,
  resolveConfig,
};

export default plugin;
