import * as nodeFs from 'node:fs';
import picomatch from 'picomatch';
import type { Dirent, FileSystemAdapter } from './fs.ts';
import { createGitignore, type Gitignore, type GitignoreDir, type GlobExclude } from './gitignore.ts';
import { dirname, isAbsolute, isSameOrAncestor, join, normalizeDirectory, relative, toPosix } from './path.ts';

type ListingFilter = Gitignore | GlobExclude;
type VisibleListings = Map<string, { node?: GitignoreDir; entries: Dirent[] }>;
type Matcher = (dir: string, name: string) => boolean;

export interface GlobInputs {
  directories: Set<string>;
  files: Set<string>;
  missing: Set<string>;
  readError?: boolean;
}

export interface GlobOptions {
  cwd: string;
  gitignore?: Gitignore;
  exclude?: GlobExclude | string[];
  dot?: boolean;
  onlyDirectories?: boolean;
  absolute?: boolean;
  followSymbolicLinks?: boolean;
  caseSensitiveMatch?: boolean;
  inputs?: GlobInputs;
}

const isGitignoreFile = (entry: Dirent) => entry.name === '.gitignore' && entry.isFile();
const child = (dir: string, name: string) => (dir.endsWith('/') ? dir + name : `${dir}/${name}`);
const relativeChild = (dir: string, name: string) => (dir ? `${dir}/${name}` : name);
const realpath = (fs: FileSystemAdapter, path: string) => toPosix(fs.realpathSync(path));

type Start = { dir: string; rel: string; real: string };

export const isDynamicPattern = (pattern: string) => {
  const scan = picomatch.scan(pattern);
  return scan.isGlob || scan.negated;
};

const globSymbols =
  process.platform === 'win32'
    ? /(?<!\\)([()[\]{}]|^!|[!+@](?=\())/g
    : /(?<!\\)([()[\]{}*?|]|^!|[!+@](?=\()|\\(?![()[\]{}!*+?@|]))/g;

export const escapePath = (path: string) => path.replace(globSymbols, '\\$&');

const MAX_BRACE_LOOKUP_LENGTH = 255;
const literalBraceNames = /^(?:[\w@./-]*\/)?([\w.-]*)\{([\w-]+(?:,[\w-]+)+)\}$/;

const scanPattern = (pattern: string) => picomatch.scan(pattern, { tokens: true });

const addGroupParents = (parents: Set<string>, prefix: string, part: string) => {
  let partial = '';
  let closingDelimiters = '';
  let closedGroup = false;
  for (const { type, value } of picomatch.parse(part).tokens) {
    if (closedGroup && type === 'plus') return false;
    closedGroup = type === 'paren' && value === ')';
    if (type === 'slash') {
      parents.add(relativeChild(prefix, partial + closingDelimiters));
      parents.add(relativeChild(prefix, escapePath(partial)));
    } else if (type === 'paren' || type === 'brace') {
      if (value === '(') closingDelimiters = ')' + closingDelimiters;
      else if (value === '{') closingDelimiters = ',}' + closingDelimiters;
      else closingDelimiters = closingDelimiters.slice(value === '}' ? 2 : 1);
    }
    partial += value;
    if (type === 'globstar') parents.add(relativeChild(prefix, partial + closingDelimiters));
  }
  return true;
};

export class GlobWalker {
  private listings = new Map<string, Dirent[]>();
  private visibleListings = new WeakMap<ListingFilter, WeakMap<ListingFilter, VisibleListings>>();
  private scans = new Map<string, ReturnType<typeof scanPattern>>();
  private regex = new Map<string, RegExp>();
  private matchers = new Map<string, Matcher>();
  private reads = new Map<string, Promise<void>>();
  private fs: FileSystemAdapter;

  constructor(options: { fs?: FileSystemAdapter } = {}) {
    this.fs = options.fs ?? nodeFs;
  }

  hasGitignore(dir: string) {
    return this.listings.get(dir)?.some(isGitignoreFile);
  }

  private viewsFor(filter: ListingFilter, exclude: ListingFilter) {
    let byExclusion = this.visibleListings.get(filter);
    if (!byExclusion) this.visibleListings.set(filter, (byExclusion = new WeakMap()));
    let views = byExclusion.get(exclude);
    if (!views) byExclusion.set(exclude, (views = new Map()));
    return views;
  }

  private scan(pattern: string) {
    let scan = this.scans.get(pattern);
    if (!scan) this.scans.set(pattern, (scan = scanPattern(pattern)));
    return scan;
  }

  private compile(pattern: string, dot: boolean, nocase: boolean) {
    const key = (dot ? '+' : '-') + (nocase ? 'i' : '') + pattern;
    let re = this.regex.get(key);
    if (!re) this.regex.set(key, (re = picomatch.makeRe(pattern, { dot, posix: true, nonegate: true, nocase })));
    return re;
  }

  private matcher(patterns: string[], dot: boolean, nocase: boolean, base = ''): Matcher {
    const key = (dot ? '+' : '-') + (nocase ? 'i' : '') + base + '\0' + patterns.join('\0');
    const cached = this.matchers.get(key);
    if (cached) return cached;
    const exact = new Map<string, Set<string>>();
    const names = new Set<string>();
    const pathRegexes: string[] = [];
    const nameRegexes: string[] = [];
    const captureRegexes: RegExp[] = [];
    const useScopedBraceLookup = base !== '';
    for (const pattern of patterns) {
      const relative = base ? pattern.slice(base.length + 1) : pattern;
      const byName = dot && relative.startsWith('**/') && !relative.includes('/', 3);
      const p = byName ? relative.slice(3) : pattern;
      const scan = this.scan(p);
      const isLiteral = !scan.isGlob && !p.includes('\\') && !scan.negated;
      if (!nocase && byName && isLiteral) {
        names.add(p);
        continue;
      }
      const slash = pattern.lastIndexOf('/');
      const dir = slash === -1 ? '' : pattern.slice(0, slash);
      let entries = exact.get(dir);
      if (!entries) exact.set(dir, (entries = new Set()));
      entries.add(pattern.slice(slash + 1));
      if (!nocase) {
        if (isLiteral) continue;
        const brace =
          useScopedBraceLookup && p.length <= MAX_BRACE_LOOKUP_LENGTH && p.endsWith('}') && literalBraceNames.exec(p);
        if (brace) {
          const [, prefix, alternatives] = brace;
          const literals = byName ? names : entries;
          for (const alternative of alternatives.split(',')) literals.add(prefix + alternative);
          continue;
        }
      }
      const regex = this.compile(p, dot, nocase);
      if (/\\[1-9]|\(\?</.test(regex.source)) captureRegexes.push(this.compile(pattern, dot, nocase));
      else (byName ? nameRegexes : pathRegexes).push(regex.source);
    }
    const flags = nocase ? 'i' : '';
    const nameRe = nameRegexes.length ? new RegExp(nameRegexes.join('|'), flags) : undefined;
    const pathRe = pathRegexes.length ? new RegExp(pathRegexes.join('|'), flags) : undefined;
    const match = (dir: string, name: string) => {
      if ((names.size && names.has(name)) || nameRe?.test(name) || exact.get(dir)?.has(name)) return true;
      if (!pathRe && !captureRegexes.length) return false;
      const path = relativeChild(dir, name);
      if (pathRe?.test(path)) return true;
      for (const re of captureRegexes) if (re.test(path)) return true;
      return false;
    };
    this.matchers.set(key, match);
    return match;
  }

  private read(dir: string, real: string) {
    let read = this.reads.get(real);
    if (!read) {
      read = new Promise(resolve =>
        this.fs.readdir(dir, { withFileTypes: true }, (error, entries) => {
          if (!error) this.listings.set(real, entries);
          this.reads.delete(real);
          resolve();
        })
      );
      this.reads.set(real, read);
    }
    return read;
  }

  globSync(patterns: string[], options: GlobOptions): Set<string> {
    return this.walk(patterns, options)();
  }

  async glob(patterns: string[], options: GlobOptions): Promise<Set<string>> {
    const deferred: Promise<void>[] = [];
    const finish = this.walk(patterns, options, deferred);
    while (deferred.length > 0) await Promise.all(deferred.splice(0));
    return finish();
  }

  private walk(patterns: string[], options: GlobOptions, deferred?: Promise<void>[]): () => Set<string> {
    if (!Array.isArray(patterns)) throw new TypeError(`Expected an array of patterns, received ${patterns}`);
    const cwd = normalizeDirectory(options.cwd);
    const {
      gitignore,
      dot = false,
      onlyDirectories = false,
      absolute = false,
      followSymbolicLinks = true,
      caseSensitiveMatch = true,
      inputs,
    } = options;
    const fs = this.fs;
    const nocase = !caseSensitiveMatch;
    const exclude = typeof options.exclude === 'function' ? options.exclude : undefined;
    let escapedCwd: string | undefined;
    const normalize = (pattern: string) => {
      let p = join(pattern);
      if (p[0] !== '\\' && isAbsolute(p)) {
        escapedCwd ??= escapePath(cwd);
        if (escapedCwd !== cwd && isSameOrAncestor(escapedCwd, p)) p = cwd + p.slice(escapedCwd.length);
        p = relative(cwd, p);
      } else if (p === '..' || p.startsWith('../')) p = relative(cwd, join(cwd, p));
      p = p.replace(/\/$/, '') || '.';
      return p[0] === '!' && p[1] !== '(' ? `\\${p}` : p;
    };
    const excluded: string[] = [];
    if (Array.isArray(options.exclude)) for (const p of options.exclude) if (p) excluded.push(normalize(p));
    const groups = new Map<string, { patterns: string[]; parents: Set<string> | undefined }>();
    let commonRoot: string | undefined;
    for (const input of patterns) {
      if (!input) continue;
      if (input.startsWith('!') && !input.startsWith('!(')) {
        excluded.push(normalize(input.slice(1)));
        continue;
      }
      if (!onlyDirectories && input.endsWith('/')) continue;
      const p = normalize(input);
      const scan = this.scan(p);
      const parts = scan.parts ?? [p];
      const tokens = scan.tokens;
      let i = 0;
      while (tokens && i < parts.length - 1 && !tokens[i].isGlob && !tokens[i].backslashes) i++;
      if (onlyDirectories && i > 0 && i === parts.length - 1 && parts[i] === '**' && parts[i - 1] !== '..') i--;
      const base = parts.slice(0, i).join('/');
      commonRoot ??= base;
      while (commonRoot && base !== commonRoot && !base.startsWith(commonRoot + '/')) {
        const slash = commonRoot.lastIndexOf('/');
        commonRoot = slash === -1 ? '' : commonRoot.slice(0, slash);
      }
      let group = groups.get(base);
      if (!group) groups.set(base, (group = { patterns: [], parents: new Set() }));
      group.patterns.push(p);
      if (!group.parents) continue;
      let prefix = base;
      for (; i < parts.length; i++) {
        const part = parts[i];
        if (part.includes('/')) {
          if (!addGroupParents(group.parents, prefix, part)) {
            group.parents = undefined;
            break;
          }
          if (tokens?.[i].isExtglob) group.parents.add(relativeChild(prefix, '**'));
        }
        prefix = relativeChild(prefix, part);
        if (i < parts.length - 1 || part === '**') group.parents.add(prefix);
        if (part === '**' && dot) break;
      }
    }
    const found = new Set<string>();
    if (!groups.size) return () => found;
    const ignore = excluded.length ? this.matcher(excluded, dot, nocase) : undefined;
    const observed = inputs && gitignore ? new Set<GitignoreDir>() : undefined;
    const filter = gitignore ?? exclude;
    const views = filter && this.viewsFor(filter, exclude ?? filter);
    const list = (dir: string, real = dir) => {
      inputs?.directories.add(dir);
      const cached = views?.get(dir);
      if (cached) {
        if (observed && cached.node) observed.add(cached.node);
        return cached.entries;
      }
      let entries = this.listings.get(real);
      if (!entries) {
        try {
          entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
          if (inputs) inputs.readError = true;
          return [];
        }
        this.listings.set(real, entries);
      }
      if (!views) return entries;
      const node = gitignore?.dir(dir, entries.some(isGitignoreFile));
      if (observed && node) observed.add(node);
      const visible = [];
      for (const e of entries)
        if (!exclude?.(dir, e.name) && !node?.isIgnored(e.name, e.isDirectory())) visible.push(e);
      views.set(dir, { node, entries: visible });
      return visible;
    };

    const roots = new Map<string, Start[]>();
    const root = (base: string): Start[] => {
      let starts = roots.get(base);
      if (starts) return starts;
      starts = [];
      if (!base || /^(?:\.\.(?:\/|$))+$/.test(base)) {
        const path = base ? join(cwd, base) : cwd;
        if (gitignore?.isIgnored(path, true)) observed?.add(gitignore.dir(dirname(path)));
        else starts.push({ dir: path, rel: base, real: path });
      } else {
        const slash = base.lastIndexOf('/');
        const name = base.slice(slash + 1);
        const key = nocase ? name.toLowerCase() : name;
        for (const parent of root(slash === -1 ? '' : base.slice(0, slash))) {
          if (ignore?.(parent.rel, name)) continue;
          for (const e of list(parent.dir, parent.real)) {
            if ((nocase ? e.name.toLowerCase() : e.name) !== key) continue;
            const dir = child(parent.dir, e.name);
            const rel = relativeChild(parent.rel, e.name);
            if (e.isDirectory()) starts.push({ dir, rel, real: child(parent.real, e.name) });
            else if (e.isSymbolicLink()) {
              const startingDirectory = commonRoot === base || commonRoot?.startsWith(base + '/');
              if ((followSymbolicLinks || startingDirectory) && !gitignore?.isIgnored(dir, true)) {
                let real = dir;
                try {
                  real = realpath(fs, dir);
                } catch {}
                starts.push({ dir, rel, real });
              }
            }
            if (!nocase) break;
          }
        }
      }
      roots.set(base, starts);
      return starts;
    };

    const plans = [];
    for (const [base, group] of groups) plans.push({ base, group, starts: root(base) });
    for (const { base, group, starts } of plans) {
      if (!starts.length) continue;
      const match = this.matcher(group.patterns, dot, nocase, base);
      const parents = group.parents;
      const descend =
        !parents || (dot && parents.has(relativeChild(base, '**')))
          ? () => true
          : parents.size
            ? this.matcher([...parents], dot, nocase, base)
            : undefined;
      const isAboveCwd = base === '..' || base.startsWith('../');
      const visit = (dir: string, relDir: string, real: string, links?: Set<string>): void => {
        if (deferred && !this.listings.has(real)) {
          const next = () => {
            if (this.listings.has(real)) visit(dir, relDir, real, links);
            else list(dir, real);
          };
          deferred.push(this.read(dir, real).then(next));
          return;
        }
        let realDir: string | undefined;
        for (const entry of list(dir, real)) {
          const name = entry.name;
          if (ignore?.(relDir, name)) continue;
          let isDir = entry.isDirectory();
          let isFile = entry.isFile();
          let chain = links;
          let linked: string | undefined;
          if (entry.isSymbolicLink()) {
            if (!followSymbolicLinks) continue;
            try {
              const full = child(dir, name);
              const target = realpath(fs, full);
              realDir ??= realpath(fs, dir);
              if (links?.has(target) || isSameOrAncestor(target, realDir)) continue;
              const stat = fs.statSync(full, { throwIfNoEntry: false });
              if (!stat) continue;
              isDir = stat.isDirectory();
              isFile = stat.isFile();
              chain = new Set(links).add(target);
              linked = target;
            } catch {
              continue;
            }
          }
          if ((onlyDirectories ? isDir : isFile) && match(relDir, name)) {
            const path = absolute
              ? child(dir, name)
              : isAboveCwd
                ? relative(cwd, child(dir, name))
                : relativeChild(relDir, name);
            found.add(onlyDirectories && path !== '.' ? path + '/' : path);
          }
          if (isDir && descend?.(relDir, name))
            visit(child(dir, name), relativeChild(relDir, name), linked ?? child(real, name), chain);
        }
      };
      for (const start of starts) {
        if (onlyDirectories && group.patterns.includes('.') && !ignore?.('', '.')) {
          inputs?.directories.add(start.dir);
          if (fs.statSync(start.dir, { throwIfNoEntry: false })?.isDirectory()) found.add(absolute ? start.dir : '.');
        }
        visit(start.dir, start.rel, start.real);
      }
    }
    return () => {
      if (inputs && gitignore && observed) gitignore.collectInputs(inputs, observed);
      return found;
    };
  }
}

type StandaloneGlobOptions = Omit<GlobOptions, 'gitignore'> & {
  gitignore?: boolean | Gitignore;
  fs?: FileSystemAdapter;
};

const toWalkerOptions = (options: StandaloneGlobOptions): GlobOptions => {
  const { gitignore = true, fs } = options;
  return { ...options, gitignore: gitignore === true ? createGitignore(options.cwd, { fs }) : gitignore || undefined };
};

export const globSync = (patterns: string[], options: StandaloneGlobOptions) =>
  new GlobWalker(options).globSync(patterns, toWalkerOptions(options));

export const glob = async (patterns: string[], options: StandaloneGlobOptions) =>
  new GlobWalker(options).glob(patterns, toWalkerOptions(options));
