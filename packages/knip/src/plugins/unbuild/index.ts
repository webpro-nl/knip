import type { Args } from '../../types/args.ts';
import type { Plugin, PluginOptions, ResolveFromAST } from '../../types/config.ts';
import { getStaticConfig } from '../../typescript/ast-helpers.ts';
import { arrayify } from '../../util/array.ts';
import { prependDirToPattern } from '../../util/glob.ts';
import { type Input, toEntry, toEntryPath } from '../../util/input.ts';
import type { UnbuildConfig, UnbuildEntry } from './types.ts';

// https://github.com/unjs/unbuild#unbuild

const title = 'unbuild';

const enablers = ['unbuild'];

const config = ['build.config.{js,cjs,mjs,ts,mts,cts,json}'];

// The mkdist builder takes a directory, and is the default for an input with a trailing slash
// https://github.com/unjs/unbuild/blob/v3.6.1/src/build.ts
const getInputs = (entry: string | UnbuildEntry, cwd: string): Input[] => {
  const { input, builder, pattern, globOptions }: UnbuildEntry = typeof entry === 'string' ? { input: entry } : entry;
  const isMkdist = builder ? builder === 'mkdist' : input.endsWith('/');
  if (!isMkdist) return [toEntryPath(input, { dir: cwd, production: true, allowIncludeExports: true })];
  const patterns = arrayify(pattern ?? '**').map(pattern => prependDirToPattern(input, pattern));
  for (const ignore of arrayify(globOptions?.ignore)) patterns.push(prependDirToPattern(input, `!${ignore}`));
  return patterns.map(id => toEntry(id, { production: true, allowIncludeExports: true }));
};

const resolveConfig = (config: UnbuildConfig, { cwd }: PluginOptions) =>
  [config].flat().flatMap(({ entries }) => entries?.flatMap(entry => getInputs(entry, cwd)) ?? []);

const defineBuildConfig = { module: 'unbuild', name: 'defineBuildConfig' };

const hasEntryLists = (config: UnbuildConfig) =>
  [config].flat().every(({ entries }) => entries === undefined || Array.isArray(entries));

const resolveFromAST: ResolveFromAST = (program, options) => {
  const config: UnbuildConfig | undefined = getStaticConfig(
    program,
    { entries: { input: true, builder: true, pattern: true, globOptions: { ignore: true } } },
    defineBuildConfig
  );
  if (!config || !hasEntryLists(config)) return { isLoadConfig: true };
  return { inputs: resolveConfig(config, options), isLoadConfig: false };
};

const args: Args = {
  config: ['config'],
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
  resolveFromAST,
  args,
};

export default plugin;
