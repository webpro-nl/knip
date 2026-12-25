import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveFromAST } from '../../types/config.ts';
import { getStaticConfig } from '../../typescript/ast-helpers.ts';
import { arrayify } from '../../util/array.ts';
import { prependDirToPattern } from '../../util/glob.ts';
import { toEntry } from '../../util/input.ts';
import type { UnbuildConfig, UnbuildEntry } from './types.ts';

// https://github.com/unjs/unbuild#unbuild

const title = 'unbuild';

const enablers = ['unbuild'];

const config = ['build.config.{js,cjs,mjs,ts,mts,cts,json}'];

// The mkdist builder takes a directory, and is the default for an input with a trailing slash
// https://github.com/unjs/unbuild/blob/v3.6.1/src/build.ts
const getEntryPatterns = (entry: string | UnbuildEntry) => {
  const { input, builder, pattern, globOptions }: UnbuildEntry = typeof entry === 'string' ? { input: entry } : entry;
  const isMkdist = builder ? builder === 'mkdist' : input.endsWith('/');
  if (!isMkdist) return [input];
  const patterns = arrayify(pattern ?? '**').map(pattern => prependDirToPattern(input, pattern));
  for (const ignore of arrayify(globOptions?.ignore)) patterns.push(prependDirToPattern(input, `!${ignore}`));
  return patterns;
};

const resolveConfig = (config: UnbuildConfig) => {
  return [config]
    .flat()
    .map(obj => obj.entries)
    .flatMap(entries => entries?.flatMap(getEntryPatterns) ?? [])
    .map(id => toEntry(id, { production: true, allowIncludeExports: true }));
};

const defineBuildConfig = { module: 'unbuild', name: 'defineBuildConfig' };

const hasEntryLists = (config: UnbuildConfig) =>
  [config].flat().every(({ entries }) => entries === undefined || Array.isArray(entries));

const resolveFromAST: ResolveFromAST = program => {
  const config: UnbuildConfig | undefined = getStaticConfig(
    program,
    { entries: { input: true, builder: true, pattern: true, globOptions: { ignore: true } } },
    defineBuildConfig
  );
  if (!config || !hasEntryLists(config)) return { isLoadConfig: true };
  return { inputs: resolveConfig(config), isLoadConfig: false };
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
