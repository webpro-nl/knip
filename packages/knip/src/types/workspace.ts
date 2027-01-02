export type DependencySet = Set<string>;
export type DependencyArray = Array<string>;

export type WorkspaceIgnores = {
  ignoreDependencies: (string | RegExp)[];
  ignoreBinaries: (string | RegExp)[];
  ignoreUnresolved: (string | RegExp)[];
  unusedIgnoreDependencies: Set<string | RegExp>;
  unusedIgnoreBinaries: Set<string | RegExp>;
  unusedIgnoreUnresolved: Set<string | RegExp>;
  ignoreConfigKeys: Record<
    'ignoreDependencies' | 'ignoreBinaries' | 'ignoreUnresolved',
    Map<string | RegExp, string | undefined>
  >;
};

type WorkspaceManifest = WorkspaceIgnores & {
  workspaceDir: string;
  manifestPath: string;
  manifestStr: string;
  dependencies: DependencyArray;
  devDependencies: DependencyArray;
  peerDependencies: DependencySet;
  optionalPeerDependencies: DependencySet;
  requiredPeerDependencies: DependencyArray;
  optionalDependencies: DependencySet;
  uninstalledOptionalDependencies: DependencySet;
  allDependencies: DependencySet;
  typeReferences?: DependencySet;
  engines: Record<string, string>;
  isPrivate: boolean;
};

export type WorkspaceManifests = Map<string, WorkspaceManifest>;

export type HostDependencies = Map<string, Array<{ name: string; isPeerOptional: boolean }>>;

type PackageName = string;
type BinaryName = string;

export type InstalledBinaries = Map<PackageName, Set<BinaryName>>;
