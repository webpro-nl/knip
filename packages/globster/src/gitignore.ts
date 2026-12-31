import * as nodeFs from 'node:fs';
import type { FileSystemAdapter } from './fs.ts';
import type { GlobInputs } from './glob-walker.ts';
import { child, isSameOrAncestor, join, normalizeDirectory, parentOf, rootOf, toAbsolute, toPosix } from './path.ts';

type Segment = {
  isGlobstar: boolean;
  literal: string | undefined;
  prefix: string | undefined;
  suffix: string | undefined;
  infix: string | undefined;
  source: string;
  regex: RegExp | undefined;
};

type Rule = { id: number; negated: boolean; dirOnly: boolean; segments: Segment[] };

type Item = { rule: Rule; positions: number[]; isFinal: boolean; isStationary: boolean };

type Group = {
  negated: boolean;
  names: Set<string> | undefined;
  prefixes: string[] | undefined;
  suffixes: string[] | undefined;
  infixes: string[] | undefined;
  name: RegExp | undefined;
  dirNames: Set<string> | undefined;
  dirName: RegExp | undefined;
};

type Chain = { items: Item[]; progressing: Item[]; groups: Group[] };

const EMPTY: Chain = { items: [], progressing: [], groups: [] };

const GLOBSTAR: Segment = {
  isGlobstar: true,
  literal: undefined,
  prefix: undefined,
  suffix: undefined,
  infix: undefined,
  source: '.*',
  regex: undefined,
};

const ANY_DIRECTORY: Segment = { ...GLOBSTAR, isGlobstar: false, regex: /./s };

let ruleId = 0;

const escape = (value: string) => value.replace(/[$()*+.?[\\\]^{|}]/g, '\\$&');

const escapeClass = (value: string) => value.replace(/[-\\\]^]/g, '\\$&');

const posixClasses = new Map([
  ['alnum', 'A-Za-z0-9'],
  ['alpha', 'A-Za-z'],
  ['blank', ' \t'],
  ['cntrl', '\\x00-\\x1f\\x7f'],
  ['digit', '0-9'],
  ['graph', '\\x21-\\x7e'],
  ['lower', 'a-z'],
  ['print', '\\x20-\\x7e'],
  ['punct', '\\x21-\\x2f\\x3a-\\x40\\x5b-\\x60\\x7b-\\x7e'],
  ['space', ' \t\n\r'],
  ['upper', 'A-Z'],
  ['xdigit', '0-9A-Fa-f'],
]);

const toBracketSource = (part: string, start: number): [string, number] => {
  let i = start + 1;
  const negated = part[i] === '!' || part[i] === '^';
  if (negated) i++;
  let body = '';
  let classEnd = -1;
  do {
    if (i >= part.length) return ['(?!)', i];
    if (part[i] === '[' && part[i + 1] === ':') {
      if (classEnd < i) classEnd = part.indexOf(']', i + 2);
      if (classEnd === -1) return ['(?!)', part.length];
      if (part[classEnd - 1] === ':' && classEnd > i + 2) {
        const source = posixClasses.get(part.slice(i + 2, classEnd - 1));
        if (!source) return ['(?!)', part.length];
        body += source;
        i = classEnd;
        continue;
      }
    }
    const char = (part[i] === '\\' ? part[++i] : part[i]) ?? '';
    if (part[i + 1] === '-' && part[i + 2] !== undefined && part[i + 2] !== ']') {
      i += 2;
      const end = (part[i] === '\\' ? part[++i] : part[i]) ?? '';
      body += end >= char ? `${escapeClass(char)}-${escapeClass(end)}` : escapeClass(char);
    } else body += escapeClass(char);
  } while (part[++i] !== ']');
  return [negated ? `[^${body}]` : `[${body}]`, i];
};

const toSource = (part: string) => {
  let source = '';
  for (let i = 0; i < part.length; i++) {
    const char = part[i];
    if (char === '*') {
      while (part[i + 1] === '*') i++;
      source += '.*';
    } else if (char === '?') source += '.';
    else if (char === '[') {
      const [bracket, end] = toBracketSource(part, i);
      source += bracket;
      i = end;
    } else if (char === '\\') source += escape(part[++i] ?? '');
    else source += escape(char);
  }
  return source;
};

const toSegment = (part: string, isLast: boolean): Segment => {
  if (part.length > 1 && /^\*+$/.test(part)) return GLOBSTAR;
  const wildcard = part.search(/[*?[\\]/);
  const literal = wildcard === -1 ? part : undefined;
  const isSuffix = wildcard === 0 && part[0] === '*' && part.length > 1 && !/[*?[\\]/.test(part.slice(1));
  const isPrefix = wildcard === part.length - 1 && part[wildcard] === '*' && wildcard > 0;
  const source = literal === undefined ? toSource(part) : part;
  return {
    isGlobstar: false,
    literal,
    prefix: isPrefix ? part.slice(0, -1) : undefined,
    suffix: isSuffix ? part.slice(1) : undefined,
    infix: isLast && part[0] === '*' ? /^\*([^*?[\\]+)\*$/.exec(part)?.[1] : undefined,
    source,
    regex: isLast || literal !== undefined ? undefined : new RegExp(`^${source}$`, 's'),
  };
};

const isEscaped = (value: string, index: number) => {
  let start = index;
  while (value[start - 1] === '\\') start--;
  return (index - start) % 2 === 1;
};

const splitSegments = (pattern: string) => {
  const bracket = pattern.indexOf('[');
  if (bracket === -1 || !pattern.includes('/', bracket)) return pattern.split('/');
  const parts: string[] = [];
  let start = 0;
  for (let i = 0; i < pattern.length; i++) {
    if (pattern[i] === '[' && !isEscaped(pattern, i)) i = toBracketSource(pattern, i)[1];
    else if (pattern[i] === '/') {
      parts.push(pattern.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(pattern.slice(start));
  return parts;
};

const parse = (content: string, rules: Rule[] = []) => {
  for (let line of (content.charCodeAt(0) === 0xfeff ? content.slice(1) : content).split('\n')) {
    if (line.endsWith('\r')) line = line.slice(0, -1);
    if (line === '' || line[0] === '#') continue;
    if (line.endsWith(' ')) {
      let end = line.length - 1;
      while (line[end - 1] === ' ') end--;
      line = line.slice(0, isEscaped(line, end) ? end + 1 : end);
    }
    const negated = line[0] === '!';
    let pattern = negated ? line.slice(1) : line;
    const dirOnly = pattern.endsWith('/');
    if (dirOnly) pattern = pattern.slice(0, -1);
    if (isEscaped(pattern, pattern.length)) continue;
    const parts = pattern.includes('/') ? splitSegments(pattern.replace(/^\//, '')) : ['**', pattern];
    const segments: Segment[] = [];
    for (let i = 0; i < parts.length; i++) {
      if (i < parts.length - 1 && /^\*{2,}\\$/.test(parts[i])) {
        segments.push(ANY_DIRECTORY, GLOBSTAR);
        continue;
      }
      const segment = toSegment(parts[i], i === parts.length - 1);
      if (!(segment.isGlobstar && segments[segments.length - 1]?.isGlobstar)) segments.push(segment);
    }
    rules.push({ id: ruleId++, negated, dirOnly, segments });
  }
  return rules;
};

const close = (segments: Segment[], positions: number[]) => {
  for (let i = 0; i < positions.length; i++) {
    const p = positions[i];
    if (segments[p].isGlobstar && p + 1 < segments.length && !positions.includes(p + 1)) positions.push(p + 1);
  }
  return positions;
};

const toItem = (rule: Rule, positions: number[]): Item => {
  const { segments } = rule;
  const last = segments.length - 1;
  let first = positions[0];
  for (const p of positions) if (p < first) first = p;
  return {
    rule,
    positions,
    isFinal: positions.includes(last),
    isStationary: first >= last - 1 && segments[first].isGlobstar,
  };
};

const advance = (item: Item, name: string) => {
  if (item.isStationary) return item;
  const { segments } = item.rule;
  const positions: number[] = [];
  for (const p of item.positions) {
    const segment = segments[p];
    const next = segment.isGlobstar
      ? p
      : p < segments.length - 1 && (segment.regex ? segment.regex.test(name) : segment.literal === name)
        ? p + 1
        : -1;
    if (next !== -1 && !positions.includes(next)) positions.push(next);
  }
  if (positions.length === 0) return;
  close(segments, positions);
  let isSame = positions.length === item.positions.length;
  for (const p of positions) if (!item.positions.includes(p)) isSame = false;
  return isSame ? item : toItem(item.rule, positions);
};

const isUnchanged = (chain: Chain, name: string) => {
  for (const item of chain.progressing) if (advance(item, name) !== item) return false;
  return true;
};

const toRegExp = (sources: string[]) =>
  sources.length > 0 ? new RegExp(`^(?:${sources.join('|')})$`, 's') : undefined;

const toGroup = (items: Item[]): Group => {
  const names = new Set<string>();
  const prefixes: string[] = [];
  const suffixes: string[] = [];
  const infixes: string[] = [];
  const name: string[] = [];
  const dirNames = new Set<string>();
  const dirName: string[] = [];
  for (const { rule } of items) {
    const segment = rule.segments[rule.segments.length - 1];
    if (segment.literal !== undefined) (rule.dirOnly ? dirNames : names).add(segment.literal);
    else if (rule.dirOnly) dirName.push(segment.source);
    else if (segment.prefix !== undefined) prefixes.push(segment.prefix);
    else if (segment.suffix !== undefined) suffixes.push(segment.suffix);
    else if (segment.infix !== undefined) infixes.push(segment.infix);
    else name.push(segment.source);
  }
  return {
    negated: items[0].rule.negated,
    names: names.size > 0 ? names : undefined,
    prefixes: prefixes.length > 0 ? prefixes : undefined,
    suffixes: suffixes.length > 0 ? suffixes : undefined,
    infixes: infixes.length > 0 ? infixes : undefined,
    name: toRegExp(name),
    dirNames: dirNames.size > 0 ? dirNames : undefined,
    dirName: toRegExp(dirName),
  };
};

const toGroups = (items: Item[]) => {
  const groups: Group[] = [];
  let members: Item[] = [];
  for (const item of items) {
    if (!item.isFinal) continue;
    if (members.length > 0 && members[0].rule.negated !== item.rule.negated) {
      groups.push(toGroup(members));
      members = [];
    }
    members.push(item);
  }
  if (members.length > 0) groups.push(toGroup(members));
  return groups;
};

const hasPrefix = (name: string, prefixes: string[]) => {
  for (const prefix of prefixes) if (name.startsWith(prefix)) return true;
  return false;
};

const hasSuffix = (name: string, suffixes: string[]) => {
  for (const suffix of suffixes) if (name.endsWith(suffix)) return true;
  return false;
};

const hasInfix = (name: string, infixes: string[]) => {
  for (const infix of infixes) if (name.includes(infix)) return true;
  return false;
};

const match = (groups: Group[], name: string, isDir: boolean) => {
  for (const group of groups) {
    if (
      group.names?.has(name) ||
      (group.prefixes && hasPrefix(name, group.prefixes)) ||
      (group.suffixes && hasSuffix(name, group.suffixes)) ||
      (group.infixes && hasInfix(name, group.infixes)) ||
      group.name?.test(name) ||
      (isDir && (group.dirNames?.has(name) || group.dirName?.test(name)))
    )
      return !group.negated;
  }
};

type ReadOptions = { encoding: 'utf8'; flag?: number };
const FOLLOW: ReadOptions = { encoding: 'utf8' };
const NO_FOLLOW: ReadOptions = { encoding: 'utf8', flag: nodeFs.constants?.O_NOFOLLOW };

const probe = (fs: FileSystemAdapter, path: string, noFollow: boolean) => {
  try {
    return noFollow ? fs.lstatSync(path, { throwIfNoEntry: false }) : fs.statSync(path, { throwIfNoEntry: false });
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOTDIR')) throw error;
  }
};

const read = (fs: FileSystemAdapter, filePath: string, isPresent?: boolean, unreadable?: string[]) => {
  const noFollow = filePath.endsWith('/.gitignore');
  if (!(isPresent ?? probe(fs, filePath, noFollow)?.isFile())) return;
  try {
    return fs.readFileSync(filePath, noFollow ? NO_FOLLOW : FOLLOW);
  } catch {
    unreadable?.push(filePath);
  }
};

export type GlobExclude = (dir: string, name: string) => boolean;

export interface GitignoreDir {
  readonly path: string;
  readonly parent: GitignoreDir | undefined;
  readonly ignored: boolean;
  readonly ruleFiles: readonly string[];
  isIgnored(name: string, isDir: boolean): boolean;
}

class Directory {
  readonly path: string;
  readonly parent: Directory | undefined;
  readonly ignored: boolean;
  readonly ruleFiles: string[];
  readonly rules: Chain;
  readonly exclude: GlobExclude | undefined;

  constructor(
    path: string,
    parent: Directory | undefined,
    ignored: boolean,
    rules: Chain,
    exclude: GlobExclude | undefined,
    ruleFiles: string[]
  ) {
    this.path = path;
    this.parent = parent;
    this.ignored = ignored;
    this.rules = rules;
    this.exclude = exclude;
    this.ruleFiles = ruleFiles;
  }

  isIgnored(name: string, isDir: boolean) {
    return this.ignored || this.exclude?.(this.path, name) || match(this.rules.groups, name, isDir) === true;
  }
}

const findGitRoot = (fs: FileSystemAdapter, cwd: string, metadataPaths: string[], found?: Set<string>) => {
  const rootLength = rootOf(cwd).length;
  for (let dir = cwd; ;) {
    const dotGit = child(dir, '.git');
    metadataPaths.push(dotGit);
    const stat = fs.statSync(dotGit, { throwIfNoEntry: false });
    if (stat?.isDirectory() || stat?.isFile()) found?.add(dotGit);
    if (stat?.isDirectory()) return { root: dir, gitDir: dotGit };
    if (stat?.isFile()) {
      const gitdir = /^gitdir:\s*(.+)$/m.exec(fs.readFileSync(dotGit, FOLLOW))?.[1].trim();
      return { root: dir, gitDir: gitdir ? toAbsolute(toPosix(gitdir), dir) : undefined };
    }
    const parent = parentOf(dir, rootLength);
    if (parent === dir) return { root: dir, gitDir: undefined };
    dir = parent;
  }
};

export const getGitRoot = (dir: string, options: { fs?: FileSystemAdapter } = {}) =>
  findGitRoot(options.fs ?? nodeFs, normalizeDirectory(dir), []).root;

const getExcludePath = (fs: FileSystemAdapter, gitDir: string, metadataPaths: string[], found: Set<string>) => {
  const commonDirPath = `${gitDir}/commondir`;
  const commonDir = read(fs, commonDirPath)?.trim();
  if (commonDir !== undefined) found.add(commonDirPath);
  const excludePath = `${commonDir ? toAbsolute(toPosix(commonDir), gitDir) : gitDir}/info/exclude`;
  metadataPaths.push(commonDirPath, excludePath);
  return excludePath;
};

type Options = { exclude?: GlobExclude; hasGitignore?: (dir: string) => boolean | undefined; fs?: FileSystemAdapter };

export interface Gitignore {
  readonly root: string;
  dir(path: string, hasGitignore?: boolean): GitignoreDir;
  isIgnored(path: string, isDir?: boolean): boolean;
  collectInputs(inputs: GlobInputs, dirs: Iterable<GitignoreDir>): void;
}

export const createGitignore = (directory: string, options: Options = {}): Gitignore => {
  const cwd = normalizeDirectory(directory);
  const { exclude, fs = nodeFs } = options;
  const metadataPaths: string[] = [];
  const found = new Set<string>();
  const unreadable: string[] = [];
  const { root, gitDir } = findGitRoot(fs, cwd, metadataPaths, found);
  const excludePath = gitDir && getExcludePath(fs, gitDir, metadataPaths, found);
  const rootPrefix = root.endsWith('/') ? root : `${root}/`;
  const rootLength = rootOf(root).length;
  const nodes = new Map<string, Directory>();
  const groupsCache = new Map<string, Group[]>();

  const extend = (parent: Chain, name: string, rules: Rule[]): Chain => {
    if (rules.length === 0 && isUnchanged(parent, name)) return parent;
    const items: Item[] = [];
    const progressing: Item[] = [];
    for (let i = rules.length - 1; i >= 0; i--) items.push(toItem(rules[i], close(rules[i].segments, [0])));
    for (const item of parent.items) {
      const next = advance(item, name);
      if (next) items.push(next);
    }
    let key = '';
    for (const item of items) {
      if (item.isFinal) key += `${item.rule.id},`;
      if (!item.isStationary) progressing.push(item);
    }
    let groups = groupsCache.get(key);
    if (!groups) groupsCache.set(key, (groups = toGroups(items)));
    return { items, progressing, groups };
  };

  const createRoot = (hasGitignore?: boolean) => {
    const ruleFiles: string[] = [];
    const rules: Rule[] = [];
    const add = (filePath: string, isPresent?: boolean) => {
      const content = read(fs, filePath, isPresent, unreadable);
      if (content === undefined) return;
      found.add(filePath);
      ruleFiles.push(filePath);
      parse(content, rules);
    };
    if (excludePath) add(excludePath);
    add(`${rootPrefix}.gitignore`, hasGitignore);
    return new Directory(root, undefined, false, extend(EMPTY, '', rules), exclude, ruleFiles);
  };

  const dir = (path: string, gitignoreFile?: boolean): Directory => {
    const cached = nodes.get(path);
    if (cached) return cached;
    const hasGitignore = gitignoreFile ?? options.hasGitignore?.(path);
    let node: Directory;
    if (path === root) node = createRoot(hasGitignore);
    else if (!path.startsWith(rootPrefix)) node = new Directory(path, undefined, false, EMPTY, exclude, []);
    else {
      const parent = dir(parentOf(path, rootLength));
      const name = path.slice(path.lastIndexOf('/') + 1);
      if (parent.isIgnored(name, true) && !isSameOrAncestor(path, cwd))
        node = new Directory(path, parent, true, EMPTY, exclude, []);
      else {
        const filePath = hasGitignore !== false ? `${path}/.gitignore` : undefined;
        const content = filePath && read(fs, filePath, hasGitignore, unreadable);
        const rules = extend(parent.rules, name, content === undefined ? [] : parse(content));
        const ruleFiles = filePath && content !== undefined ? [filePath] : [];
        node = new Directory(path, parent, false, rules, exclude, ruleFiles);
      }
    }
    nodes.set(path, node);
    return node;
  };

  const isIgnored = (path: string, isDir?: boolean) => {
    const node = dir(parentOf(path, rootLength));
    const name = path.slice(path.lastIndexOf('/') + 1);
    let ignored = node.isIgnored(name, isDir ?? false);
    if (isDir === undefined && ignored !== node.isIgnored(name, true))
      ignored = probe(fs, path, true)?.isDirectory() ? !ignored : ignored;
    return ignored && !isSameOrAncestor(path, cwd);
  };

  const collectInputs = (inputs: GlobInputs, dirs: Iterable<GitignoreDir>) => {
    const { directories, files, missing } = inputs;
    if (unreadable.length > 0) inputs.readError = true;
    for (const path of metadataPaths) (found.has(path) ? files : missing).add(path);
    const seen = new Set<GitignoreDir>();
    for (const node of dirs) {
      for (let n: GitignoreDir | undefined = node; n && !seen.has(n); n = n.parent) {
        seen.add(n);
        for (const path of n.ruleFiles) files.add(path);
        if (directories.has(n.path)) continue;
        const ruleFile = join(n.path, '.gitignore');
        if (!n.ruleFiles.includes(ruleFile)) missing.add(ruleFile);
      }
    }
  };

  return { root, dir, isIgnored, collectInputs };
};
