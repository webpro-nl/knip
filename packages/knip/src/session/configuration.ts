import picomatch from 'picomatch';
import { KNIP_CONFIG_LOCATIONS } from '../constants.ts';
import type { MainOptions } from '../util/create-options.ts';
import { expandIgnorePatterns, removeProductionSuffix } from '../util/glob.ts';
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  isInNodeModules,
  join,
  relative,
  toAbsolute,
  toPosix,
  toRelative,
} from '../util/path.ts';
import type { WatchChange } from '../util/watch.ts';

export class SessionConfigurationChangedError extends Error {
  constructor(filePath: string) {
    super(`Configuration changed (${filePath})`);
  }
}

type Matcher = { dir: string; isMatch: (filePath: string) => boolean };

export class ConfigurationFiles {
  paths = new Set<string>();
  entryPaths = new Set<string>();
  private importers = new Map<string, Set<string>>();
  private matchers: Matcher[] = [];
  private entryMatchers: Matcher[] = [];

  constructor(options: MainOptions) {
    const manifests = [];
    for (const pattern of options.workspaces) manifests.push(join(pattern, 'package.json'));
    this.addPatterns(options.cwd, [...KNIP_CONFIG_LOCATIONS, 'pnpm-workspace.yaml', '**/.gitignore', ...manifests]);
    if (options.configFilePath) this.paths.add(options.configFilePath);
    for (const filePath of options.preprocessorInputs) if (isAbsolute(filePath)) this.paths.add(filePath);
  }

  addPatterns(dir: string, patterns: string[], matchers = this.matchers) {
    const included = [];
    const excluded: string[] = [];
    for (const pattern of patterns) {
      if (pattern.startsWith('!')) excluded.push(toRelative(pattern.slice(1), dir));
      else included.push(toRelative(pattern, dir));
    }
    if (included.length === 0) return;
    matchers.push({ dir, isMatch: picomatch(included, { dot: true, ignore: expandIgnorePatterns(excluded) }) });
  }

  addEntryPatterns(dir: string, patterns: Iterable<string>) {
    this.addPatterns(dir, Array.from(patterns, removeProductionSuffix), this.entryMatchers);
  }

  isEntryPath(filePath: string) {
    const stem = filePath.slice(0, -extname(filePath).length);
    if (this.entryPaths.has(filePath) || this.entryPaths.has(stem)) return true;
    if (basename(stem) === 'index' && this.entryPaths.has(dirname(stem))) return true;
    return this.entryMatchers.some(({ dir, isMatch }) => isMatch(relative(dir, filePath)));
  }

  addImport(importer: string, imported: string) {
    this.paths.add(imported);
    const importers = this.importers.get(imported);
    if (importers) importers.add(importer);
    else this.importers.set(imported, new Set([importer]));
  }

  getAffected(changes: WatchChange[], cwd: string) {
    const affected = new Set<string>();
    for (const change of changes) affected.add(toAbsolute(toPosix(change.filePath), cwd));
    for (const filePath of affected) {
      for (const importer of this.importers.get(filePath) ?? []) affected.add(importer);
    }
    return affected;
  }

  getChange(changes: WatchChange[], cwd: string) {
    for (const change of changes) {
      const filePath = toAbsolute(toPosix(change.filePath), cwd);
      if (
        this.paths.has(filePath) ||
        (!isInNodeModules(filePath) && this.matchers.some(({ dir, isMatch }) => isMatch(relative(dir, filePath))))
      )
        return new SessionConfigurationChangedError(toRelative(filePath, cwd));
    }
  }
}
