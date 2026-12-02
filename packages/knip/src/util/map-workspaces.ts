import { readFile } from 'node:fs/promises';
import { getGlobState } from './glob.ts';
import type { PackageJson, WorkspacePackage } from '../types/package-json.ts';
import { debugLog } from './debug.ts';
import { ConfigurationError } from './errors.ts';
import { logWarning } from './log.ts';
import { isStartsLikePackageName } from './modules.ts';
import { getPackageName } from './package-name.ts';
import { join } from './path.ts';

type Packages = Map<string, WorkspacePackage>;
type WorkspacePkgNames = Set<string>;

const dependencyTypes = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'] as const;

const getAliasedWorkspacePkgName = (range: string) => {
  if (!range.startsWith('workspace:')) return;
  const spec = range.slice(10);
  const at = spec.lastIndexOf('@');
  if (at > 0 && isStartsLikePackageName(spec)) return spec.slice(0, at);
};

export default async function mapWorkspaces(cwd: string, workspaces: string[]): Promise<[Packages, WorkspacePkgNames]> {
  const packages: Packages = new Map();
  const wsPkgNames: WorkspacePkgNames = new Set();

  const patterns = ['!**/node_modules/**'];
  for (const pattern of workspaces) {
    patterns.push(
      pattern.startsWith('!') ? '!' + join(pattern.slice(1), 'package.json') : join(pattern, 'package.json')
    );
  }
  const matches = Array.from(getGlobState(cwd).walker.globSync(patterns, { cwd }));

  for (const match of matches.sort()) {
    const name = match === 'package.json' ? '.' : match.replace(/\/package\.json$/, '');
    const dir = join(cwd, name);
    const manifestPath = join(cwd, match);
    try {
      const manifestStr = (await readFile(manifestPath, 'utf8')).replace(/^﻿/, '');
      const manifest: PackageJson = JSON.parse(manifestStr);
      const pkgName = getPackageName(manifest, dir);
      const pkg: WorkspacePackage = { dir, name, pkgName, manifestPath, manifestStr, manifest, aliases: new Map() };
      packages.set(name, pkg);
      if (pkgName) wsPkgNames.add(pkgName);
      else throw new ConfigurationError(`Missing package name in ${manifestPath}`);
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
        debugLog('*', `Unable to load package.json for ${name}`);
      } else if (error instanceof SyntaxError) {
        logWarning(`Skipping workspace ${name}: invalid JSON in ${manifestPath} (${error.message})`);
      } else throw error;
    }
  }

  for (const { manifest, aliases } of packages.values()) {
    for (const type of dependencyTypes) {
      const dependencies = manifest[type];
      if (!dependencies) continue;
      for (const alias in dependencies) {
        const pkgName = getAliasedWorkspacePkgName(dependencies[alias]);
        if (pkgName && pkgName !== alias && wsPkgNames.has(pkgName)) aliases.set(alias, pkgName);
      }
    }
  }

  return [packages, wsPkgNames];
}
