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
  const { input, builder, pattern }: UnbuildEntry = typeof entry === 'string' ? { input: entry } : entry;
  const isMkdist = builder ? builder === 'mkdist' : input.endsWith('/');
  return isMkdist ? arrayify(pattern ?? '**').map(pattern => prependDirToPattern(input, pattern)) : [input];
};

const resolveConfig = (config: UnbuildConfig) => {
  return [config]
    .flat()
    .map(obj => obj.entries)
    .flatMap(entries => entries?.flatMap(getEntryPatterns) ?? [])
    .map(id => toEntry(id));
};

const defineBuildConfig = { module: 'unbuild', name: 'defineBuildConfig' };

const hasEntryLists = (config: UnbuildConfig) =>
  [config].flat().every(({ entries }) => entries === undefined || Array.isArray(entries));

const resolveFromAST: ResolveFromAST = program => {
  const config: UnbuildConfig | undefined = getStaticConfig(
    program,
    { entries: { input: true, builder: true, pattern: true } },
    defineBuildConfig
  );
  if (!config || !hasEntryLists(config)) return { isLoadConfig: true };
  return { inputs: resolveConfig(config), isLoadConfig: false };
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
  resolveFromAST,
};

export default plugin;
