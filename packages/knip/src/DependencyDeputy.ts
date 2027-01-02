import type { IgnoreItem, Workspace } from './ConfigurationChief.ts';
import {
  DT_SCOPE,
  IGNORE_DEFINITELY_TYPED,
  IGNORED_DEPENDENCIES,
  IGNORED_RUNTIME_DEPENDENCIES,
  ROOT_WORKSPACE_NAME,
} from './constants.ts';
import { getDependencyMetaData } from './manifest/index.ts';
import { PackagePeeker } from './PackagePeeker.ts';
import type { ConfigurationHint, Counters, Issue, Issues, IssueType } from './types/issues.ts';
import type { PackageJson } from './types/package-json.ts';
import type {
  DependencyArray,
  DependencySet,
  HostDependencies,
  InstalledBinaries,
  WorkspaceIgnores,
  WorkspaceManifests,
} from './types/workspace.ts';
import type { MainOptions } from './util/create-options.ts';
import {
  getDefinitelyTypedFor,
  getPackageFromDefinitelyTyped,
  getPackageNameFromModuleSpecifier,
  isBuiltin,
  isDefinitelyTyped,
} from './util/modules.ts';
import { findMatch, toRegexOrString } from './util/regex.ts';

const filterIsProduction = (id: string | RegExp, isProduction: boolean) =>
  typeof id === 'string' ? (isProduction || !id.endsWith('!') ? id.replace(/!$/, '') : undefined) : id;

const toIgnoreMap = (items: IgnoreItem[], toId: (id: string | RegExp) => string | RegExp | undefined = id => id) => {
  const ids = new Set<string | RegExp>();
  const ignores = new Map<string | RegExp, string | undefined>();
  for (const item of items) {
    const id = toId(item.value);
    if (id === undefined || ids.has(id)) continue;
    ids.add(id);
    ignores.set(toRegexOrString(id), item.configKey);
  }
  return ignores;
};

interface IgnoreItems {
  ignoreDependencies: IgnoreItem[];
  ignoreBinaries: IgnoreItem[];
  ignoreUnresolved: IgnoreItem[];
}

interface DependencyReferenceOptions {
  specifier: string;
  isDevOnly?: boolean;
  isTypeOnly?: boolean;
  isResolved?: boolean;
  isPublishedType?: boolean;
  isCaught?: boolean;
  isDevelopment?: boolean;
}

/**
 * - Stores manifests
 * - Stores referenced external dependencies
 * - Stores binaries and peer dependencies
 * - Settles dependency issues
 * - Provides configuration hints
 */
export class DependencyDeputy {
  isProduction;
  isStrict;
  isReportDependencies;
  private readonly protectTypeDependencies;
  _manifests: WorkspaceManifests = new Map();
  workspacePkgNames: Set<string> = new Set();
  referencedDependencies: Map<string, Set<string>>;
  hostDependencies: Map<string, HostDependencies>;
  installedBinaries: Map<string, InstalledBinaries>;
  hasTypesIncluded: Map<string, Set<string>>;
  rootIgnores: WorkspaceIgnores | undefined;

  constructor({ isProduction, isStrict, isReportDependencies, isFix, isFixDependencies }: MainOptions) {
    this.isProduction = isProduction;
    this.isStrict = isStrict;
    this.isReportDependencies = isReportDependencies;
    this.protectTypeDependencies = isStrict && isFix && isFixDependencies;
    this.referencedDependencies = new Map();
    this.hostDependencies = new Map();
    this.installedBinaries = new Map();
    this.hasTypesIncluded = new Map();
  }

  private toWorkspaceIgnores({ ignoreDependencies, ignoreBinaries, ignoreUnresolved }: IgnoreItems): WorkspaceIgnores {
    const toId = (id: string | RegExp) => filterIsProduction(id, this.isProduction);
    const ignoreConfigKeys = {
      ignoreDependencies: toIgnoreMap(ignoreDependencies, toId),
      ignoreBinaries: toIgnoreMap(ignoreBinaries, toId),
      ignoreUnresolved: toIgnoreMap(ignoreUnresolved),
    };
    return {
      ignoreDependencies: [...ignoreConfigKeys.ignoreDependencies.keys()],
      ignoreBinaries: [...ignoreConfigKeys.ignoreBinaries.keys()],
      ignoreUnresolved: [...ignoreConfigKeys.ignoreUnresolved.keys()],
      unusedIgnoreDependencies: new Set(ignoreConfigKeys.ignoreDependencies.keys()),
      unusedIgnoreBinaries: new Set(ignoreConfigKeys.ignoreBinaries.keys()),
      unusedIgnoreUnresolved: new Set(ignoreConfigKeys.ignoreUnresolved.keys()),
      ignoreConfigKeys,
    };
  }

  public addWorkspace({
    name,
    dir,
    manifestPath,
    manifestStr,
    manifest,
    ...ignores
  }: IgnoreItems & {
    name: string;
    dir: string;
    manifestPath: string;
    manifestStr: string;
    manifest: PackageJson;
  }) {
    const dependencies = Object.keys(manifest.dependencies ?? {});
    const peerDependencies = Object.keys(manifest.peerDependencies ?? {});
    const optionalDependencies = Object.keys(manifest.optionalDependencies ?? {});
    const optionalPeerDependencies: Set<string> = new Set();
    if (manifest.peerDependenciesMeta) {
      for (const dep of peerDependencies) {
        if (manifest.peerDependenciesMeta[dep]?.optional) optionalPeerDependencies.add(dep);
      }
    }
    const requiredPeerDependencies = peerDependencies.filter(dep => !optionalPeerDependencies.has(dep));
    const devDependencies = Object.keys(manifest.devDependencies ?? {});
    const allDependencies = [...dependencies, ...devDependencies, ...peerDependencies, ...optionalDependencies];
    const uninstalledOptionalDependencies = new Set<string>();

    const packageNames = [
      ...dependencies,
      ...peerDependencies,
      ...optionalDependencies,
      ...(this.isProduction ? [] : devDependencies),
    ];

    if (this.isReportDependencies) {
      const { hostDependencies, installedBinaries, hasTypesIncluded, uninstalledDependencies } = getDependencyMetaData({
        packageNames,
        dir,
      });

      this.setHostDependencies(name, hostDependencies);
      this.installedBinaries.set(name, installedBinaries);
      this.hasTypesIncluded.set(name, hasTypesIncluded);
      for (const dependency of optionalDependencies) {
        if (uninstalledDependencies.has(dependency)) uninstalledOptionalDependencies.add(dependency);
      }
    }

    this._manifests.set(name, {
      ...this.toWorkspaceIgnores(ignores),
      workspaceDir: dir,
      manifestPath,
      manifestStr,
      dependencies,
      devDependencies,
      peerDependencies: new Set(peerDependencies),
      optionalPeerDependencies,
      requiredPeerDependencies,
      optionalDependencies: new Set(optionalDependencies),
      uninstalledOptionalDependencies,
      allDependencies: new Set(allDependencies),
      engines: manifest.engines ?? {},
      isPrivate: Boolean(manifest.private),
    });
  }

  getWorkspaceManifest(workspaceName: string) {
    return this._manifests.get(workspaceName);
  }

  public setRootIgnores(ignores: IgnoreItems) {
    this.rootIgnores = this.toWorkspaceIgnores(ignores);
  }

  public setWorkspacePkgNames(pkgNames: Iterable<string>) {
    this.workspacePkgNames = new Set(pkgNames);
  }

  getProductionDependencies(workspaceName: string): DependencyArray {
    const manifest = this._manifests.get(workspaceName);
    if (!manifest) return [];
    if (this.isStrict) return [...manifest.dependencies, ...manifest.requiredPeerDependencies];
    return manifest.dependencies;
  }

  getDevDependencies(workspaceName: string): DependencyArray {
    return this._manifests.get(workspaceName)?.devDependencies ?? [];
  }

  private dependencyCache = new Map<string, DependencySet>();

  getDependencies(workspaceName: string): DependencySet {
    let deps = this.dependencyCache.get(workspaceName);
    if (deps) return deps;
    const manifest = this._manifests.get(workspaceName);
    deps = manifest ? new Set([...manifest.dependencies, ...manifest.devDependencies]) : new Set();
    this.dependencyCache.set(workspaceName, deps);
    return deps;
  }

  getAllDependencies(workspaceName: string): DependencySet {
    return this._manifests.get(workspaceName)?.allDependencies ?? new Set();
  }

  addReferencedDependency(workspaceName: string, packageName: string) {
    if (!this.referencedDependencies.has(workspaceName)) {
      this.referencedDependencies.set(workspaceName, new Set());
    }
    this.referencedDependencies.get(workspaceName)?.add(packageName);
  }

  private addReference(workspaceName: string, packageName: string, isDevelopment?: boolean, isTypeOnly?: boolean) {
    if (!this.isProduction || !isDevelopment) this.addReferencedDependency(workspaceName, packageName);
    else if (isTypeOnly && this.protectTypeDependencies) {
      const manifest = this._manifests.get(workspaceName);
      if (manifest) (manifest.typeReferences ??= new Set()).add(packageName);
    }
  }

  setHostDependencies(workspaceName: string, hostDependencies: HostDependencies) {
    this.hostDependencies.set(workspaceName, hostDependencies);
  }

  getHostDependenciesFor(workspaceName: string, dependency: string) {
    return this.hostDependencies.get(workspaceName)?.get(dependency) ?? [];
  }

  getOptionalPeerDependencies(workspaceName: string): DependencySet {
    return this._manifests.get(workspaceName)?.optionalPeerDependencies ?? new Set();
  }

  /**
   * Returns `true` to indicate the external dependency has been handled properly. When `false`, the call-site probably
   * wants to mark the dependency as "unlisted".
   */
  public maybeAddReferencedExternalDependency(
    workspace: Workspace,
    packageName: string,
    {
      specifier,
      isDevOnly,
      isTypeOnly,
      isResolved,
      isPublishedType,
      isCaught,
      isDevelopment,
    }: DependencyReferenceOptions
  ): boolean {
    if (isBuiltin(specifier)) return true;

    // Ignore self-referenced imports
    if (packageName === workspace.pkgName) return true;

    const optionalPeerDependencies = this.getOptionalPeerDependencies(workspace.name);
    const workspaceNames = this.isStrict ? [workspace.name] : [workspace.name, ...workspace.ancestors.toReversed()];
    const isDevOrTypeOnly = isDevOnly || (isTypeOnly && !isPublishedType);
    const isCaughtOptionalPeer = isCaught && optionalPeerDependencies.has(packageName);
    const closestWorkspaceName = workspaceNames.find(name =>
      this.isInDependencies(name, packageName, isDevOrTypeOnly, isCaughtOptionalPeer, !isPublishedType)
    );

    // Prevent false positives by also marking the `@types/packageName` dependency as referenced
    const typesPackageName = !isDefinitelyTyped(packageName) && getDefinitelyTypedFor(packageName);
    const closestWorkspaceNameForTypes =
      typesPackageName && workspaceNames.find(name => this.isInDependencies(name, typesPackageName, isDevOrTypeOnly));

    if (closestWorkspaceNameForTypes && !this.hasTypesIncluded.get(closestWorkspaceNameForTypes)?.has(packageName))
      this.addReference(closestWorkspaceNameForTypes, typesPackageName, isDevelopment, isTypeOnly);

    if (IGNORED_RUNTIME_DEPENDENCIES.has(packageName)) return true;

    if (closestWorkspaceName) {
      this.addReference(closestWorkspaceName, packageName, isDevelopment, isTypeOnly);
      return true;
    }
    if (closestWorkspaceNameForTypes && isTypeOnly) return true;

    if (this._manifests.get(workspace.name)?.engines[packageName]) return true;

    if (!this.isStrict && this.workspacePkgNames.has(packageName) && this._manifests.get(workspace.name)?.isPrivate) {
      this.addReference(workspace.name, packageName, isDevelopment);
      return true;
    }

    if (!this.isStrict && isResolved !== false) {
      for (const name of workspaceNames) {
        const hosts = this.getHostDependenciesFor(name, packageName);
        if (hosts.length === 0) continue;
        const m = this._manifests.get(name);
        if (m && hosts.some(h => m.allDependencies.has(h.name))) {
          this.addReference(name, packageName, isDevelopment);
          return true;
        }
      }
    }

    this.addReference(workspace.name, packageName, isDevelopment);

    return false;
  }

  public maybeAddReferencedBinary(
    workspace: Workspace,
    binaryName: string,
    isDevelopment?: boolean
  ): Set<string> | undefined {
    if (!this.isReportDependencies) return new Set();

    const workspaceNames = this.isStrict ? [workspace.name] : [workspace.name, ...workspace.ancestors.toReversed()];

    for (const name of workspaceNames) {
      const binaries = this.installedBinaries.get(name);
      if (binaries?.has(binaryName)) {
        const dependencies = binaries.get(binaryName);
        if (dependencies?.size) {
          for (const dependency of dependencies) this.addReference(name, dependency, isDevelopment);
          return dependencies;
        }
      }
    }

    const optionalDependencies = new Set<string>();
    for (const name of workspaceNames) {
      const manifest = this._manifests.get(name);
      if (!manifest) continue;
      for (const dependency of manifest.uninstalledOptionalDependencies) {
        const defaultBinaryName = dependency.replace(/^@[^/]+\//, '');
        if (defaultBinaryName === binaryName) {
          optionalDependencies.add(dependency);
          this.addReference(name, dependency, isDevelopment);
        }
      }
    }
    if (optionalDependencies.size) return optionalDependencies;

    return;
  }

  private isInDependencies(
    workspaceName: string,
    packageName: string,
    isDevOnly?: boolean,
    isCaughtOptionalPeer?: boolean,
    isOptionalAllowed?: boolean
  ) {
    const manifest = this._manifests.get(workspaceName);
    if (!manifest) return false;
    if (this.isStrict && !isDevOnly) {
      if (isCaughtOptionalPeer && manifest.optionalPeerDependencies.has(packageName)) return true;
      if (isOptionalAllowed && manifest.optionalDependencies.has(packageName)) return true;
      return this.getProductionDependencies(workspaceName).includes(packageName);
    }
    return manifest.allDependencies.has(packageName);
  }

  public settleDependencyIssues() {
    const dependencyIssues: Issue[] = [];
    const devDependencyIssues: Issue[] = [];
    const optionalPeerDependencyIssues: Issue[] = [];

    for (const [workspace, manifest] of this._manifests) {
      const { manifestPath: filePath, manifestStr } = manifest;
      const referencedDependencies = this.referencedDependencies.get(workspace);
      const hasTypesIncluded = this.hasTypesIncluded.get(workspace);
      const peeker = new PackagePeeker(manifestStr);

      const isReferencedDependency = (dependency: string, visited = new Set<string>()): boolean => {
        // Is referenced, ignore
        if (referencedDependencies?.has(dependency)) return true;

        // Prevent infinite loops for circularly referenced peer deps
        if (visited.has(dependency)) return false;
        visited.add(dependency);

        const [scope, typedDependency] = dependency.split('/');
        if (scope === DT_SCOPE) {
          const typedPackageName = getPackageFromDefinitelyTyped(typedDependency);
          // Ignore `@types/*` packages that don't have a related dependency (e.g. `@types/node`)
          if (IGNORE_DEFINITELY_TYPED.has(typedPackageName)) return true;

          // The `pkg` dependency already has types included, i.e. this `@types/pkg` is obsolete
          if (hasTypesIncluded?.has(typedPackageName)) return false;

          // Ignore typed dependencies that have a host dependency that's referenced
          // Example: `next` (host) has `react-dom` and/or `@types/react-dom` (peer), peers can be ignored if host `next` is referenced
          const hostDependencies = [
            ...this.getHostDependenciesFor(workspace, dependency),
            ...this.getHostDependenciesFor(workspace, typedPackageName),
          ];
          if (hostDependencies.length) return hostDependencies.some(host => isReferencedDependency(host.name, visited));

          if (!referencedDependencies?.has(dependency)) return false;

          return referencedDependencies.has(typedPackageName);
        }

        // A dependency may not be referenced, but it may be a peer dep of another.
        // If that host is also not referenced we'll report this dependency as unused.
        const hostDependencies = this.getHostDependenciesFor(workspace, dependency);

        return hostDependencies.some(hostDependency => isReferencedDependency(hostDependency.name, visited));
      };

      const isNotReferencedDependency = (dependency: string): boolean => !isReferencedDependency(dependency);

      for (const symbol of this.getProductionDependencies(workspace).filter(isNotReferencedDependency)) {
        const position =
          peeker.getPropertyLocation('dependencies', symbol) ?? peeker.getPropertyLocation('peerDependencies', symbol);
        const issue: Issue = { type: 'dependencies', workspace, filePath, symbol, fixes: [], ...position };
        if (manifest.typeReferences?.has(symbol)) issue.isFixable = false;
        dependencyIssues.push(issue);
      }

      for (const symbol of this.getDevDependencies(workspace)) {
        if (!manifest.dependencies.includes(symbol) && !isNotReferencedDependency(symbol)) continue;
        const position = peeker.getPropertyLocation('devDependencies', symbol);
        devDependencyIssues.push({ type: 'devDependencies', filePath, workspace, symbol, fixes: [], ...position });
      }
      for (const symbol of this.getOptionalPeerDependencies(workspace)) {
        if (!referencedDependencies?.has(symbol)) continue;
        if (manifest.dependencies.includes(symbol) || manifest.devDependencies.includes(symbol)) continue;
        const pos = peeker.getPropertyLocation('peerDependencies', symbol);
        optionalPeerDependencyIssues.push({
          type: 'optionalPeerDependencies',
          filePath,
          workspace,
          symbol,
          fixes: [],
          ...pos,
        });
      }
    }

    return { dependencyIssues, devDependencyIssues, optionalPeerDependencyIssues };
  }

  handleIgnoredDependencies(issues: Issues, counters: Counters, type: IssueType) {
    for (const key in issues[type]) {
      const issueSet = issues[type][key];
      for (const issueKey in issueSet) {
        const issue = issueSet[issueKey];
        const packageName = getPackageNameFromModuleSpecifier(issue.symbol);
        if (!packageName) continue;
        if (IGNORED_DEPENDENCIES.has(packageName)) {
          // Don't ignore a devDependency that duplicates a production dependency
          if (type === 'devDependencies') {
            const manifest = this.getWorkspaceManifest(issue.workspace);
            if (manifest?.dependencies.includes(packageName)) continue;
          }
          delete issueSet[issueKey];
          counters[type]--;
        } else {
          const manifest = this.getWorkspaceManifest(issue.workspace);
          if (manifest) {
            const ignoreItem = findMatch(manifest.ignoreDependencies, packageName);
            if (ignoreItem) {
              delete issueSet[issueKey];
              counters[type]--;
              manifest.unusedIgnoreDependencies.delete(ignoreItem);
            } else if (issue.workspace !== ROOT_WORKSPACE_NAME) {
              const manifest = this._manifests.get(ROOT_WORKSPACE_NAME) ?? this.rootIgnores;
              if (manifest) {
                const ignoreItem = findMatch(manifest.ignoreDependencies, packageName);
                if (ignoreItem) {
                  delete issueSet[issueKey];
                  counters[type]--;
                  manifest.unusedIgnoreDependencies.delete(ignoreItem);
                }
              }
            }
          }
        }
      }
    }
  }

  handleIgnoredBinaries(issues: Issues, counters: Counters, type: IssueType) {
    for (const key in issues[type]) {
      const issueSet = issues[type][key];
      for (const issueKey in issueSet) {
        const issue = issueSet[issueKey];
        const manifest = this.getWorkspaceManifest(issue.workspace);
        if (manifest) {
          const ignoreItem = findMatch(manifest.ignoreBinaries, issue.symbol);
          if (ignoreItem) {
            delete issueSet[issueKey];
            counters[type]--;
            manifest.unusedIgnoreBinaries.delete(ignoreItem);
          } else {
            const manifest = this._manifests.get(ROOT_WORKSPACE_NAME) ?? this.rootIgnores;
            if (manifest) {
              const ignoreItem = findMatch(manifest.ignoreBinaries, issue.symbol);
              if (ignoreItem) {
                delete issueSet[issueKey];
                counters[type]--;
                manifest.unusedIgnoreBinaries.delete(ignoreItem);
              }
            }
          }
        }
      }
    }
  }

  handleIgnoredUnresolved(issues: Issues, counters: Counters) {
    for (const key in issues.unresolved) {
      const issueSet = issues.unresolved[key];
      for (const issueKey in issueSet) {
        const issue = issueSet[issueKey];
        const manifest = this.getWorkspaceManifest(issue.workspace);
        if (manifest) {
          const ignoreItem = findMatch(manifest.ignoreUnresolved, issue.symbol);
          if (ignoreItem) {
            delete issueSet[issueKey];
            counters.unresolved--;
            manifest.unusedIgnoreUnresolved.delete(ignoreItem);
          } else {
            const manifest = this._manifests.get(ROOT_WORKSPACE_NAME) ?? this.rootIgnores;
            if (manifest) {
              const ignoreItem = findMatch(manifest.ignoreUnresolved, issue.symbol);
              if (ignoreItem) {
                delete issueSet[issueKey];
                counters.unresolved--;
                manifest.unusedIgnoreUnresolved.delete(ignoreItem);
              }
            }
          }
        }
      }
    }
  }

  public removeIgnoredIssues({ issues, counters }: { issues: Issues; counters: Counters }) {
    this.handleIgnoredDependencies(issues, counters, 'dependencies');
    this.handleIgnoredDependencies(issues, counters, 'devDependencies');
    this.handleIgnoredDependencies(issues, counters, 'optionalPeerDependencies');
    this.handleIgnoredDependencies(issues, counters, 'unlisted');
    this.handleIgnoredDependencies(issues, counters, 'unresolved');
    this.handleIgnoredBinaries(issues, counters, 'binaries');
    this.handleIgnoredUnresolved(issues, counters);
  }

  public getConfigurationHints() {
    const configurationHints: ConfigurationHint[] = [];
    const workspaceIgnores: Iterable<[string, WorkspaceIgnores]> = this.rootIgnores
      ? [...this._manifests, [ROOT_WORKSPACE_NAME, this.rootIgnores]]
      : this._manifests;

    for (const [workspaceName, manifest] of workspaceIgnores) {
      const toHint = (type: keyof typeof manifest.ignoreConfigKeys, identifier: string | RegExp): ConfigurationHint => {
        const configKey = manifest.ignoreConfigKeys[type].get(identifier);
        return configKey ? { workspaceName, identifier, type, configKey } : { workspaceName, identifier, type };
      };
      for (const identifier of manifest.unusedIgnoreDependencies) {
        configurationHints.push(toHint('ignoreDependencies', identifier));
      }
      for (const identifier of manifest.unusedIgnoreBinaries) {
        configurationHints.push(toHint('ignoreBinaries', identifier));
      }
      for (const identifier of manifest.unusedIgnoreUnresolved) {
        configurationHints.push(toHint('ignoreUnresolved', identifier));
      }
    }

    return configurationHints;
  }

  public addIgnoredDependencies(workspaceName: string, identifier: string) {
    this._manifests.get(workspaceName)?.ignoreDependencies.push(toRegexOrString(identifier));
  }

  public addIgnoredBinaries(workspaceName: string, identifier: string) {
    this._manifests.get(workspaceName)?.ignoreBinaries.push(toRegexOrString(identifier));
  }

  public addIgnoredUnresolved(workspaceName: string, identifier: string) {
    this._manifests.get(workspaceName)?.ignoreUnresolved.push(toRegexOrString(identifier));
  }
}
