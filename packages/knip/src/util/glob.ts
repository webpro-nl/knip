import { statSync } from 'node:fs';
import { debugLogObject } from './debug.ts';
import { createGitignore, getGitRoot, GlobWalker, type Gitignore, type GlobInputs } from 'globster';
import { createGlobCache } from './glob-cache.ts';
import { timerify } from './Performance.ts';
import { dirname, isAbsolute, isSameOrAncestor, join, relative, resolveCwd } from './path.ts';

interface GlobOptions {
  cwd: string;
  dir?: string;
  patterns: string[];
  gitignore?: boolean;
  label?: string;
}

const excludeNodeModules = (_dir: string, name: string) => name === 'node_modules';
const excludeNodeModulesAndGit = (_dir: string, name: string) => name === 'node_modules' || name === '.git';
const namesGit = (pattern: string) => pattern.split('/').includes('.git');

const createGlobState = (cwd: string, useGitignore: boolean, cacheLocation?: string) => {
  const walker = new GlobWalker();
  const cache = cacheLocation ? createGlobCache(cacheLocation) : undefined;
  const hasGitignore = (dir: string) => walker.hasGitignore(dir) ?? cache?.knownGitignores.get(dir);
  const engines = new Map<string, Gitignore>();
  let runRoot: string | undefined;
  const getGitignore = (queryDir: string) => {
    const dir = isSameOrAncestor(cwd, queryDir) ? cwd : queryDir;
    const cached = engines.get(dir);
    if (cached) return cached;
    const root = getGitRoot(dir);
    let engine = engines.get(root);
    if (!engine) {
      runRoot ??= dir === cwd ? root : getGitRoot(cwd);
      const scope = root === runRoot ? cwd : root;
      engine = createGitignore(scope, { exclude: excludeNodeModulesAndGit, hasGitignore });
      engines.set(root, engine);
    }
    for (let parent = dir; !engines.has(parent); parent = dirname(parent)) engines.set(parent, engine);
    return engine;
  };
  const dirMtimes = cache ? undefined : new Map<string, number | undefined>();
  return { cwd, walker, cache, dirMtimes, getGitignore: useGitignore ? getGitignore : undefined };
};

const readDirectoryMtime = (dir: string) => {
  try {
    const stat = statSync(dir, { throwIfNoEntry: false });
    return stat?.isDirectory() ? stat.mtimeMs : undefined;
  } catch {
    return undefined;
  }
};

export const getDirectoryMtime = (dir: string): number | undefined => {
  const globState = state.run;
  if (globState?.cache) return globState.cache.directoryMtime(dir);
  const memo = globState?.dirMtimes;
  if (!memo) return readDirectoryMtime(dir);
  if (memo.has(dir)) return memo.get(dir);
  const mtime = readDirectoryMtime(dir);
  memo.set(dir, mtime);
  return mtime;
};

type GlobState = ReturnType<typeof createGlobState>;
const state: { run?: GlobState; query?: GlobState } = {};

export const resetGlobs = (cwd: string, gitignore: boolean, cacheLocation?: string) => {
  state.query = undefined;
  return (state.run = createGlobState(cwd, gitignore, cacheLocation));
};

export const getGlobState = (cwd: string) => {
  if (state.run) return state.run;
  if (state.query?.cwd !== cwd) state.query = createGlobState(cwd, true);
  return state.query;
};

export const isGitIgnored = (path: string, isDir?: boolean) => {
  const globState = state.run ?? state.query;
  if (!globState?.getGitignore) return false;
  const { cwd } = globState;
  const absolute = isAbsolute(path);
  const point = absolute && path.endsWith('/') ? resolveCwd(path) : path;
  const dir = absolute && !isSameOrAncestor(point, cwd) ? dirname(point) : cwd;
  return globState.getGitignore(dir).isIgnored(point, isDir);
};

export const removeProductionSuffix = (pattern: string) => pattern.replace(/!$/, '');

export const prependDirToPattern = (dir: string, pattern: string) => {
  if (pattern.startsWith('!')) return `!${join(dir, pattern.slice(1))}`;
  return join(dir, pattern);
};

export const rebasePattern = (pattern: string, base: string, dir: string) => {
  const isNegated = pattern.startsWith('!');
  const id = isNegated ? pattern.slice(1) : pattern;
  const rebased = relative(dir, isAbsolute(id) ? id : join(base, id));
  return isNegated ? `!${rebased}` : rebased;
};

export const negate = (pattern: string) => pattern.replace(/^!?/, '!');
export const hasProductionSuffix = (pattern: string) => pattern.endsWith('!');
export const hasNoProductionSuffix = (pattern: string) => !pattern.endsWith('!');

export const expandIgnorePatterns = (patterns: Iterable<string>) => {
  const result: string[] = [];
  for (const pattern of patterns) {
    result.push(pattern);
    if (pattern !== '*' && pattern !== '**') result.push(pattern + '/**');
  }
  return result;
};

const defaultGlob = ({ cwd, dir = cwd, patterns, gitignore: useGitignore = true, label }: GlobOptions) => {
  const input = patterns.map(removeProductionSuffix);
  const state = getGlobState(cwd);
  const gitignore = useGitignore ? state.getGitignore?.(cwd) : undefined;
  const exclude = gitignore ? undefined : input.some(namesGit) ? excludeNodeModules : excludeNodeModulesAndGit;
  const find = (inputs?: GlobInputs) =>
    state.walker.globSync(input, {
      cwd: dir,
      gitignore,
      exclude,
      dot: true,
      absolute: true,
      followSymbolicLinks: false,
      inputs,
    });
  const paths = state.cache
    ? state.cache.get([state.cwd, cwd, dir, 'project', gitignore?.root ?? '', ...input], find, !!gitignore)
    : find();
  debugLogObject(relative(cwd, dir), label ? `Finding ${label}` : 'Finding paths', () => ({ patterns: input, paths }));
  return paths;
};

const syncGlob = ({
  cwd,
  patterns,
  gitignore: useGitignore,
}: {
  cwd: string;
  patterns: string | string[];
  gitignore?: boolean;
}) => {
  const state = getGlobState(cwd);
  const gitignore = useGitignore ? state.getGitignore?.(cwd) : undefined;
  const input = typeof patterns === 'string' ? [patterns] : patterns;
  const find = (inputs?: GlobInputs) =>
    state.walker.globSync(input, { cwd, absolute: true, followSymbolicLinks: false, inputs, gitignore });
  return state.cache
    ? state.cache.get([state.cwd, cwd, 'sync', gitignore?.root ?? '', ...input], find, !!gitignore)
    : find();
};

const dirGlob = ({ cwd, patterns }: Pick<GlobOptions, 'cwd' | 'patterns'>) => {
  const state = getGlobState(cwd);
  return state.walker.globSync(patterns, {
    cwd,
    onlyDirectories: true,
    followSymbolicLinks: false,
    exclude: excludeNodeModules,
  });
};

export const _glob = timerify(defaultGlob);
export const _syncGlob = timerify(syncGlob);
export const _dirGlob = timerify(dirGlob);
