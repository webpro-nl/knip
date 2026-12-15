import { lstatSync, realpathSync } from 'node:fs';
import { DTS_EXTENSIONS } from '../constants.ts';
import type { FileNode } from '../types/module-graph.ts';
import { isBareSpecifier, type ResolvePathAliases } from '../typescript/resolve-module-names.ts';
import { createDiskCache } from './disk-cache.ts';
import { isDirectory, isFile, tryRealpath } from './fs.ts';
import { getDirectoryMtime } from './glob.ts';
import { sanitizeSpecifier } from './modules.ts';
import { dirname, extname, isInNodeModules, isSameOrAncestor, toAbsolute, toPosix } from './path.ts';
import { extensionAlias } from './resolve.ts';

type SymlinkTarget = [linkPath: string, realPath: string];

interface ResolutionSnapshot {
  dirMtimes: Map<string, number>;
  symlinks: Map<string, SymlinkTarget[]>;
}

const isIndexFile = (filePath: string) => {
  const slash = filePath.lastIndexOf('/');
  const base = slash === -1 ? filePath : filePath.slice(slash + 1);
  return base.startsWith('index.');
};

const stripTrailingSlash = (p: string) => (p.length > 1 && p.endsWith('/') ? p.slice(0, -1) : p);

const isUrlSpecifier = (specifier: string) => specifier.startsWith('http:') || specifier.startsWith('https:');

const resolveSymlinkRealpath = (filePath: string): string | undefined => {
  try {
    return toPosix(realpathSync.native(filePath));
  } catch {
    return undefined;
  }
};

// When oxc-resolver resolves with symlinks: true, a canonical path matching the
// direct candidate (exact, +known ext, /index+known ext, or extensionAlias) cannot have traversed a symlink.
const isDirectMatch = (expectedCandidate: string, resolvedFileName: string, extensionSet: ReadonlySet<string>) => {
  if (resolvedFileName === expectedCandidate) return true;
  const len = expectedCandidate.length;
  if (resolvedFileName.startsWith(expectedCandidate)) {
    const next = resolvedFileName[len];
    if (next === '.') return extensionSet.has(resolvedFileName.slice(len));
    if (next === '/' && resolvedFileName.startsWith('/index.', len)) {
      return extensionSet.has(resolvedFileName.slice(len + 6));
    }
    return false;
  }
  const ext = extname(expectedCandidate);
  const aliases = ext ? extensionAlias[ext] : undefined;
  if (!aliases) return false;
  const stemLen = len - ext.length;
  if (
    resolvedFileName.length > stemLen &&
    resolvedFileName.charCodeAt(stemLen) === 46 &&
    resolvedFileName.startsWith(expectedCandidate.slice(0, stemLen))
  ) {
    return aliases.includes(resolvedFileName.slice(stemLen));
  }
  return false;
};

// Walk candidate itself and ancestors from dirname(candidate) up through the lowest
// common ancestor with containingDir (which is guaranteed to exist on disk).
const forEachCandidateDir = (candidate: string, containingDir: string, visit: (dir: string) => boolean): boolean => {
  const clean = stripTrailingSlash(candidate);
  if (visit(clean)) return true;
  let dir = dirname(clean);
  while (true) {
    if (visit(dir)) return true;
    if (isSameOrAncestor(dir, containingDir)) return false;
    const parent = dirname(dir);
    if (parent === dir || parent === '.') return false;
    dir = parent;
  }
};

export class ResolutionCache {
  private store: ReturnType<typeof createDiskCache<ResolutionSnapshot>>;
  private cacheKey: string;
  private cwd: string;
  private realCwd: string | undefined;
  private extensionSet: Set<string>;
  private extensions: string[];
  private resolvePathAliases: ResolvePathAliases | undefined;

  private hasSnapshot = false;
  private snapshotDirty = false;
  private forceValidateAll = false;
  private changedDirs = new Set<string>();
  private invalidatedFiles = new Set<string>();
  private dirMtimes = new Map<string, number>();
  private symlinks = new Map<string, SymlinkTarget[]>();
  private lstatCache = new Map<string, 'missing' | 'file' | 'dir' | 'symlink'>();

  constructor(options: {
    cacheLocation: string;
    isProduction: boolean;
    cwd: string;
    extensions: Iterable<string>;
    resolvePathAliases: ResolvePathAliases | undefined;
  }) {
    this.store = createDiskCache<ResolutionSnapshot>(options.cacheLocation, 'resolutions');
    this.cacheKey = `${options.isProduction ? 'prod' : 'default'}:${options.cwd}`;
    this.cwd = options.cwd;
    this.extensionSet = new Set([...options.extensions, ...DTS_EXTENSIONS, '.json', '.jsonc']);
    this.extensions = Array.from(this.extensionSet);
    this.resolvePathAliases = options.resolvePathAliases;
  }

  hasChanges(): boolean {
    return this.forceValidateAll || this.changedDirs.size > 0 || this.invalidatedFiles.size > 0;
  }

  prepare(cachedEntries: ReadonlyMap<string, unknown> | undefined, projectPaths: ReadonlySet<string>) {
    this.clearChanges();
    this.snapshotDirty = false;

    const saved = this.store.get(this.cacheKey);
    if (!saved || !(saved.dirMtimes instanceof Map) || !(saved.symlinks instanceof Map)) {
      this.hasSnapshot = false;
      this.dirMtimes = new Map();
      this.symlinks = new Map();
      // If root-graph has entries without a matching resolution snapshot, validate conservatively once.
      if (cachedEntries && cachedEntries.size > 0) this.forceValidateAll = true;
      return;
    }

    this.hasSnapshot = true;
    this.dirMtimes = new Map(saved.dirMtimes);
    this.symlinks = new Map(saved.symlinks);

    for (const [dir, savedMtime] of saved.dirMtimes) {
      if (getDirectoryMtime(dir) !== savedMtime) this.changedDirs.add(dir);
    }

    if (saved.symlinks.size > 0) this.checkSymlinks();

    // Catch deleted cached project files even when directory mtimes collide within a single filesystem tick.
    // Check disk existence because entry paths can also be added mid-walk (e.g. subpath imports / importGlobs).
    if (cachedEntries) {
      for (const filePath of cachedEntries.keys()) {
        if (!projectPaths.has(filePath) && !isFile(filePath)) {
          const dir = dirname(filePath);
          this.changedDirs.add(dir);
          if (isIndexFile(filePath)) this.changedDirs.add(dirname(dir));
        }
      }
    }
  }

  markPathsChanged(added: Iterable<string>, deleted: Iterable<string>) {
    this.clearChanges();
    for (const filePath of added) {
      const dir = dirname(filePath);
      this.changedDirs.add(dir);
      if (isIndexFile(filePath)) this.changedDirs.add(dirname(dir));
    }
    for (const filePath of deleted) {
      const dir = dirname(filePath);
      this.changedDirs.add(dir);
      if (isIndexFile(filePath)) this.changedDirs.add(dirname(dir));
    }
    if (this.symlinks.size > 0) this.checkSymlinks();
  }

  clearChanges() {
    this.changedDirs.clear();
    this.invalidatedFiles.clear();
    this.forceValidateAll = false;
    this.lstatCache.clear();
  }

  isFileAffected(filePath: string, cachedFile: FileNode): boolean {
    return !this.isFileResolutionValid(filePath, cachedFile, () => '');
  }

  private checkSymlinks() {
    const checked = new Map<string, string | undefined>();
    for (const [filePath, links] of this.symlinks) {
      for (const [linkPath, expectedTarget] of links) {
        let currentTarget = checked.get(linkPath);
        if (!checked.has(linkPath)) {
          currentTarget = resolveSymlinkRealpath(linkPath);
          checked.set(linkPath, currentTarget);
        }
        if (currentTarget !== expectedTarget) {
          this.invalidatedFiles.add(filePath);
          break;
        }
      }
    }
  }

  isFileResolutionValid(
    filePath: string,
    cachedFile: FileNode,
    resolveSpecifier: (specifier: string, containingFile: string) => string | undefined
  ): boolean {
    if (!this.forceValidateAll && this.changedDirs.size === 0 && this.invalidatedFiles.size === 0) return true;

    const isSymlinkChanged = this.invalidatedFiles.has(filePath);
    if (!this.forceValidateAll && !isSymlinkChanged && this.changedDirs.size === 0) return true;
    const containingDir = dirname(filePath);
    const checkedSpecifiers = new Set<string>();

    for (const _import of cachedFile.imports.imports) {
      const resolvedFileName = _import.filePath;
      if (!resolvedFileName || isInNodeModules(resolvedFileName)) continue;
      const { specifier } = _import;
      if (checkedSpecifiers.has(specifier)) continue;
      checkedSpecifiers.add(specifier);

      if (
        this.forceValidateAll ||
        isSymlinkChanged ||
        this.isResolvedImportAffected(containingDir, specifier, resolvedFileName)
      ) {
        if (resolveSpecifier(specifier, filePath) !== resolvedFileName) return false;
      }
    }

    for (const _import of cachedFile.imports.unresolved) {
      const { specifier } = _import;
      if (isUrlSpecifier(specifier) || checkedSpecifiers.has(specifier)) continue;
      checkedSpecifiers.add(specifier);

      if (this.forceValidateAll || isSymlinkChanged || this.isUnresolvedImportAffected(containingDir, specifier)) {
        if (resolveSpecifier(specifier, filePath) !== undefined) return false;
      }
    }

    return true;
  }

  private isResolvedImportAffected(containingDir: string, specifier: string, resolvedFileName: string): boolean {
    const targetDir = dirname(resolvedFileName);
    if (this.changedDirs.has(targetDir)) return true;
    if (isIndexFile(resolvedFileName) && this.changedDirs.has(dirname(targetDir))) return true;
    return this.isSpecifierCandidateAffected(containingDir, specifier);
  }

  private isUnresolvedImportAffected(containingDir: string, specifier: string): boolean {
    return this.isSpecifierCandidateAffected(containingDir, specifier);
  }

  private isSpecifierCandidateAffected(containingDir: string, specifier: string): boolean {
    const sanitized = sanitizeSpecifier(specifier);
    if (!isBareSpecifier(sanitized)) {
      const candidate = toAbsolute(sanitized, containingDir);
      return forEachCandidateDir(candidate, containingDir, dir => this.changedDirs.has(dir));
    }
    if (sanitized.startsWith('#')) return true;
    if (this.resolvePathAliases) {
      for (const mapped of this.resolvePathAliases(sanitized, containingDir)) {
        if (forEachCandidateDir(mapped, containingDir, dir => this.changedDirs.has(dir))) return true;
      }
    }
    return false;
  }

  private collectDecidingDirs(
    filePath: string,
    file: FileNode,
    recordDir: (dir: string) => void,
    foundLinks?: Map<string, string>
  ) {
    const containingDir = dirname(filePath);
    const seenSpecifiers = new Set<string>();
    const recordCandidate = (candidate: string) => {
      forEachCandidateDir(candidate, containingDir, dir => {
        recordDir(dir);
        return false;
      });
    };

    for (const _import of file.imports.imports) {
      const resolvedFileName = _import.filePath;
      if (!resolvedFileName || isInNodeModules(resolvedFileName)) continue;
      const { specifier } = _import;
      if (seenSpecifiers.has(specifier)) continue;
      seenSpecifiers.add(specifier);

      const targetDir = dirname(resolvedFileName);
      recordDir(targetDir);
      if (isIndexFile(resolvedFileName)) recordDir(dirname(targetDir));

      const sanitized = sanitizeSpecifier(specifier);
      if (!isBareSpecifier(sanitized)) {
        const candidate = toAbsolute(sanitized, containingDir);
        recordCandidate(candidate);
        if (foundLinks) this.findSymlinksForCandidate(candidate, resolvedFileName, foundLinks);
      } else if (this.resolvePathAliases) {
        for (const mapped of this.resolvePathAliases(sanitized, containingDir)) {
          recordCandidate(mapped);
          if (foundLinks) this.findSymlinksForCandidate(mapped, resolvedFileName, foundLinks);
        }
      }
    }

    for (const _import of file.imports.unresolved) {
      const { specifier } = _import;
      if (isUrlSpecifier(specifier) || seenSpecifiers.has(specifier)) continue;
      seenSpecifiers.add(specifier);

      const sanitized = sanitizeSpecifier(specifier);
      if (!isBareSpecifier(sanitized)) {
        recordCandidate(toAbsolute(sanitized, containingDir));
      } else if (this.resolvePathAliases) {
        for (const mapped of this.resolvePathAliases(sanitized, containingDir)) {
          recordCandidate(mapped);
        }
      }
    }
  }

  recordAnalyzedFile(filePath: string, file: FileNode) {
    const foundLinks = new Map<string, string>();
    this.collectDecidingDirs(
      filePath,
      file,
      dir => {
        if (this.dirMtimes.has(dir)) return;
        const mtime = getDirectoryMtime(dir);
        if (mtime !== undefined) {
          this.dirMtimes.set(dir, mtime);
          this.snapshotDirty = true;
        }
      },
      foundLinks
    );

    const prev = this.symlinks.get(filePath);
    if (foundLinks.size > 0) {
      const next = Array.from(foundLinks);
      if (!prev || prev.length !== next.length || prev.some(([k, v], i) => k !== next[i][0] || v !== next[i][1])) {
        this.symlinks.set(filePath, next);
        this.snapshotDirty = true;
      }
    } else if (prev) {
      this.symlinks.delete(filePath);
      this.snapshotDirty = true;
    }
  }

  removeFile(filePath: string) {
    if (this.symlinks.delete(filePath)) this.snapshotDirty = true;
  }

  private getLstatKind(filePath: string): 'missing' | 'file' | 'dir' | 'symlink' {
    const cached = this.lstatCache.get(filePath);
    if (cached !== undefined) return cached;
    let kind: 'missing' | 'file' | 'dir' | 'symlink' = 'missing';
    try {
      const stat = lstatSync(filePath, { throwIfNoEntry: false });
      if (stat) {
        if (stat.isSymbolicLink()) kind = 'symlink';
        else if (stat.isDirectory()) kind = 'dir';
        else if (stat.isFile()) kind = 'file';
      }
    } catch {}
    this.lstatCache.set(filePath, kind);
    return kind;
  }

  private findSymlinkWithExtension(
    basePath: string,
    resolvedExt: string,
    out: Map<string, string>,
    extensions: readonly string[] = this.extensions
  ): boolean {
    const resolvedIdx = resolvedExt ? extensions.indexOf(resolvedExt) : -1;
    let foundFileAtResolved = false;
    if (resolvedIdx >= 0) {
      const candidate = basePath + resolvedExt;
      const kind = this.getLstatKind(candidate);
      if (kind === 'symlink') {
        const target = resolveSymlinkRealpath(candidate);
        if (target) out.set(candidate, target);
        return true;
      }
      if (kind === 'file') foundFileAtResolved = true;
    }
    const limit = foundFileAtResolved ? resolvedIdx : extensions.length;
    for (let i = 0; i < limit; i++) {
      if (i === resolvedIdx) continue;
      const candidate = basePath + extensions[i];
      const kind = this.getLstatKind(candidate);
      if (kind === 'symlink') {
        const target = resolveSymlinkRealpath(candidate);
        if (target) out.set(candidate, target);
        return true;
      }
      if (kind === 'file') return true;
    }
    return foundFileAtResolved;
  }

  private findSymlinksForCandidate(candidate: string, resolvedFileName: string, out: Map<string, string>) {
    const clean = stripTrailingSlash(candidate);
    const realCwd = (this.realCwd ??= tryRealpath(this.cwd));
    const expectedCandidate =
      realCwd !== this.cwd && isSameOrAncestor(this.cwd, clean) ? realCwd + clean.slice(this.cwd.length) : clean;

    if (isDirectMatch(expectedCandidate, resolvedFileName, this.extensionSet)) return;

    // 1. Check ancestor directories for directory symlinks (skip when parent dirs already match).
    if (dirname(expectedCandidate) !== dirname(resolvedFileName)) {
      let dir = dirname(clean);
      while (dir !== this.cwd) {
        if (this.getLstatKind(dir) === 'symlink') {
          const target = resolveSymlinkRealpath(dir);
          if (target) out.set(dir, target);
        }
        const parent = dirname(dir);
        if (parent === dir || parent === '.') break;
        dir = parent;
      }
    }

    // 2. Check candidate itself (file symlink, directory symlink, index symlink, alias symlink, or extensionless symlink).
    const kind = this.getLstatKind(clean);
    const resolvedExt = extname(resolvedFileName);
    if (kind === 'symlink') {
      const target = resolveSymlinkRealpath(clean);
      if (target) {
        out.set(clean, target);
        if (isDirectory(target)) {
          this.findSymlinkWithExtension(`${clean}/index`, resolvedExt, out);
        }
      }
      return;
    }

    if (kind === 'dir') {
      this.findSymlinkWithExtension(`${clean}/index`, resolvedExt, out);
    } else if (kind === 'missing') {
      const cleanExt = extname(clean);
      const aliases = cleanExt ? extensionAlias[cleanExt] : undefined;
      if (aliases && this.findSymlinkWithExtension(clean.slice(0, -cleanExt.length), resolvedExt, out, aliases)) {
        return;
      }
      this.findSymlinkWithExtension(clean, resolvedExt, out);
    }
  }

  reconcile(entries: ReadonlyMap<string, { data?: FileNode }>, pruned: boolean) {
    const needsFullRebuild =
      pruned || this.forceValidateAll || this.changedDirs.size > 0 || this.invalidatedFiles.size > 0;

    if (!needsFullRebuild) {
      this.lstatCache.clear();
      if (this.hasSnapshot && !this.snapshotDirty) return;
      this.store.set(this.cacheKey, { dirMtimes: new Map(this.dirMtimes), symlinks: new Map(this.symlinks) });
      this.store.flush();
      this.hasSnapshot = true;
      this.snapshotDirty = false;
      return;
    }

    const dirMtimes = new Map<string, number>();
    const recordDir = (dir: string) => {
      if (dirMtimes.has(dir)) return;
      const mtime = getDirectoryMtime(dir);
      if (mtime !== undefined) dirMtimes.set(dir, mtime);
    };

    const rebuildSymlinks = !this.hasSnapshot;
    for (const [filePath, meta] of entries) {
      if (!meta.data) continue;
      if (rebuildSymlinks && !this.symlinks.has(filePath)) {
        const foundLinks = new Map<string, string>();
        this.collectDecidingDirs(filePath, meta.data, recordDir, foundLinks);
        if (foundLinks.size > 0) this.symlinks.set(filePath, Array.from(foundLinks));
      } else {
        this.collectDecidingDirs(filePath, meta.data, recordDir);
      }
    }

    for (const filePath of this.symlinks.keys()) {
      if (!entries.has(filePath)) this.symlinks.delete(filePath);
    }

    this.dirMtimes = dirMtimes;
    this.store.set(this.cacheKey, { dirMtimes, symlinks: new Map(this.symlinks) });
    this.store.flush();
    this.hasSnapshot = true;
    this.snapshotDirty = false;
    this.clearChanges();
  }
}
