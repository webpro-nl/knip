import picomatch from 'picomatch';
import { normalizeCompilers } from './compilers/index.ts';
import { DEFAULT_EXTENSIONS, ROOT_WORKSPACE_NAME } from './constants.ts';
import type {
  Configuration,
  IgnoreIssues,
  IgnorePatterns,
  PluginsConfiguration,
  RawConfiguration,
  RawPluginConfiguration,
  OutDirsMap,
  WorkspaceConfiguration,
} from './types/config.ts';
import type { ConfigurationHint } from './types/issues.ts';
import type { PluginName } from './types/PluginNames.ts';
import type { WorkspacePackage } from './types/package-json.ts';
import { arrayify, compact, partition } from './util/array.ts';
import type { MainOptions } from './util/create-options.ts';
import { createWorkspaceGraph, type WorkspaceGraph } from './util/create-workspace-graph.ts';
import { isDirectory, isFile } from './util/fs.ts';
import { prependDirToPattern, removeProductionSuffix } from './util/glob.ts';
import { graphSequencer } from './util/graph-sequencer.ts';
import { isPluginName } from './util/is-plugin-name.ts';
import mapWorkspaces from './util/map-workspaces.ts';
import { dirname, join, relative } from './util/path.ts';
import { normalizePluginConfig } from './util/plugin.ts';
import { toRegexOrString } from './util/regex.ts';
import { ELLIPSIS } from './util/string.ts';
import { byPathDepth } from './util/workspace.ts';
import { createWorkspaceFilePathFilter, type WorkspaceFilePathFilter } from './util/workspace-file-filter.ts';
import { selectWorkspaces } from './util/workspace-selectors.ts';

const defaultBaseFilenamePattern = '{index,cli,main}';

export const isDefaultPattern = (type: 'entry' | 'project', id: string) => {
  if (type === 'project') return id.startsWith('**/*.{js,mjs,cjs,jsx,ts,tsx,mts,cts');
  return (
    id.startsWith('{index,cli,main}.{js,mjs,cjs,jsx,ts,tsx,mts,cts') ||
    id.startsWith('src/{index,cli,main}.{js,mjs,cjs,jsx,ts,tsx,mts,cts')
  );
};

const getDefaultWorkspaceConfig = (extensions: string[] = []) => {
  const exts = [...DEFAULT_EXTENSIONS, ...extensions].map(ext => ext.slice(1)).join(',');
  return {
    entry: [`${defaultBaseFilenamePattern}.{${exts}}!`, `src/${defaultBaseFilenamePattern}.{${exts}}!`],
    project: [`**/*.{${exts}}!`],
  };
};

const defaultConfig: Configuration = {
  ignore: [],
  ignoreBinaries: [],
  ignoreGlobalBinaries: true,
  ignoreDependencies: [],
  ignoreFiles: [],
  cycles: {},
  ignoreIssues: {},
  ignoreMembers: [],
  ignoreUnresolved: [],
  ignoreWorkspaces: [],
  ignoreExportsUsedInFile: false,
  isIncludeEntryExports: false,
  isIncludeExportsUsedInSignatures: false,
  isIncludeSubpathExports: false,
  compilers: new Map(),
  rootPluginConfigs: {},
};

export type Workspace = {
  name: string;
  pkgName: string;
  dir: string;
  ancestors: string[];
  aliases: Map<string, string>;
  config: WorkspaceConfiguration;
  manifestPath: string;
  manifestStr: string;
  ignoreMembers: IgnorePatterns;
  outDirMaps?: OutDirsMap[];
  configKey: string | undefined;
};

export type IgnoreItem = { value: string | RegExp; configKey: string | undefined };

const toIgnoreItems = (values: (string | RegExp)[] | undefined, configKey?: string): IgnoreItem[] => {
  const items: IgnoreItem[] = [];
  if (values) for (const value of values) if (value) items.push({ value, configKey });
  return items;
};

/**
 * - Normalizes raw workspaces config
 * - Determines workspaces to analyze
 * - Hands out workspace and plugin configs
 */
export class ConfigurationChief {
  cwd: string;
  rawConfig?: RawConfiguration;
  isProduction: boolean;
  isStrict: boolean;
  isIncludeEntryExports: boolean;
  isIncludeSubpathExports: boolean;
  config: Configuration;
  workspace: string | string[] | undefined;
  selectedWorkspaces: Set<string> | undefined;
  workspaceFilePathFilter: WorkspaceFilePathFilter = () => true;

  workspaces: string[];
  ignoredWorkspacePatterns: string[] = [];
  workspacePackages = new Map<string, WorkspacePackage>();
  workspacesByPkgName = new Map<string, Workspace>();
  workspacesByDir = new Map<string, Workspace>();
  additionalWorkspaceNames = new Set<string>();
  availableWorkspaceNames: string[] = [];
  availableWorkspacePkgNames = new Set<string>();
  workspaceAliasNames = new Set<string>();
  workspaceGraph: WorkspaceGraph = new Map();
  private workspaceByFileCache = new Map<string, Workspace | undefined>();
  private configKeyMatchers: Array<{ key: string; isMatch: (name: string) => boolean }> | undefined;
  private configKeyByWorkspace = new Map<string, string | undefined>();

  constructor(options: MainOptions) {
    this.cwd = options.cwd;
    this.isProduction = options.isProduction;
    this.isStrict = options.isStrict;
    this.isIncludeEntryExports = options.isIncludeEntryExports;
    this.isIncludeSubpathExports = options.isIncludeSubpathExports;
    this.workspace = options.workspace;
    this.workspaces = options.workspaces;
    this.rawConfig = options.parsedConfig;
    this.config = this.normalize(options.parsedConfig ?? {});
    this.findWorkspaceByFilePath = this.findWorkspaceByFilePath.bind(this);
  }

  public getConfigurationHints() {
    const hints: ConfigurationHint[] = [];
    if (this.rawConfig) {
      if (this.workspacePackages.size > 1) {
        const entry = arrayify(this.rawConfig.entry);
        if (entry.length > 0) {
          const identifier = `[${entry[0]}${entry.length > 1 ? `, ${ELLIPSIS}` : ''}]`;
          hints.push({ type: 'entry-top-level', identifier });
        }
        const project = arrayify(this.rawConfig.project);
        if (project.length > 0) {
          const identifier = `[${project[0]}${project.length > 1 ? `, ${ELLIPSIS}` : ''}]`;
          hints.push({ type: 'project-top-level', identifier });
        }
      }
    }
    return hints;
  }

  private normalize(rawConfig: RawConfiguration): Configuration {
    const ignore = arrayify(rawConfig.ignore ?? defaultConfig.ignore);
    const ignoreFiles = arrayify(rawConfig.ignoreFiles ?? defaultConfig.ignoreFiles);
    const ignoreBinaries = rawConfig.ignoreBinaries ?? [];
    const ignoreGlobalBinaries = rawConfig.ignoreGlobalBinaries ?? defaultConfig.ignoreGlobalBinaries;
    const ignoreDependencies = rawConfig.ignoreDependencies ?? [];
    const ignoreMembers = rawConfig.ignoreMembers ?? [];
    const ignoreUnresolved = rawConfig.ignoreUnresolved ?? [];
    const ignoreExportsUsedInFile = rawConfig.ignoreExportsUsedInFile ?? false;
    const cycles = rawConfig.cycles ?? {};
    const ignoreIssues = rawConfig.ignoreIssues ?? {};
    const ignoreWorkspaces = rawConfig.ignoreWorkspaces ?? defaultConfig.ignoreWorkspaces;
    const isIncludeEntryExports = rawConfig.includeEntryExports ?? this.isIncludeEntryExports;
    const isIncludeExportsUsedInSignatures =
      rawConfig.includeExportsUsedInSignatures ?? defaultConfig.isIncludeExportsUsedInSignatures;
    const isIncludeSubpathExports = rawConfig.includeSubpathExports ?? this.isIncludeSubpathExports;

    const rootPluginConfigs: Partial<PluginsConfiguration> = {};

    for (const [pluginName, pluginConfig] of Object.entries(rawConfig)) {
      if (isPluginName(pluginName) && pluginConfig !== undefined) {
        rootPluginConfigs[pluginName] = normalizePluginConfig(pluginConfig as RawPluginConfiguration);
      }
    }

    return {
      ignore,
      ignoreFiles,
      cycles,
      ignoreBinaries,
      ignoreGlobalBinaries,
      ignoreDependencies,
      ignoreMembers,
      ignoreUnresolved,
      ignoreExportsUsedInFile,
      ignoreIssues,
      ignoreWorkspaces,
      isIncludeEntryExports,
      isIncludeExportsUsedInSignatures,
      isIncludeSubpathExports,
      compilers: normalizeCompilers(rawConfig),
      rootPluginConfigs,
    };
  }

  public async getWorkspaces() {
    this.ignoredWorkspacePatterns = this.getIgnoredWorkspacePatterns();

    this.additionalWorkspaceNames = this.getAdditionalWorkspaceNames();
    const workspaceNames = compact([...this.getListedWorkspaces(), ...this.additionalWorkspaceNames]);

    const [packages, wsPkgNames] = await mapWorkspaces(this.cwd, [...workspaceNames, '.']);

    this.workspacePackages = packages;
    for (const pkg of packages.values()) for (const alias of pkg.aliases.keys()) this.workspaceAliasNames.add(alias);

    this.availableWorkspaceNames = this.getAvailableWorkspaceNames(packages.keys());
    this.availableWorkspaceNames.sort(byPathDepth).reverse();
    this.availableWorkspacePkgNames = wsPkgNames;

    this.workspaceGraph = createWorkspaceGraph(this.cwd, this.availableWorkspaceNames, wsPkgNames, packages);

    this.selectedWorkspaces = this.getSelectedWorkspaces();

    this.workspaceFilePathFilter = createWorkspaceFilePathFilter(
      this.cwd,
      this.selectedWorkspaces,
      this.availableWorkspaceNames
    );

    const includedWorkspaces = this.getIncludedWorkspaces();

    for (const workspace of includedWorkspaces) {
      this.workspacesByPkgName.set(workspace.pkgName, workspace);
      this.workspacesByDir.set(workspace.dir, workspace);
    }

    const sorted = graphSequencer(
      this.workspaceGraph,
      Array.from(this.workspacesByDir.keys()).filter(dir => this.workspaceGraph.has(dir))
    );
    const [root, rest] = partition(sorted.chunks.flat(), dir => dir === this.cwd);
    // oxlint-disable-next-line @typescript-eslint/no-non-null-assertion
    return [...root, ...rest.reverse()].map(dir => this.workspacesByDir.get(dir)!);
  }

  private getListedWorkspaces() {
    return this.workspaces.map(pattern => pattern.replace(/(?<=!?)\.\//, ''));
  }

  private getIgnoredWorkspaces() {
    const ignoreWorkspaces = this.config.ignoreWorkspaces;
    if (this.isProduction) return ignoreWorkspaces.map(removeProductionSuffix);
    return ignoreWorkspaces.filter(pattern => !pattern.endsWith('!'));
  }

  private getIgnoredWorkspacePatterns() {
    const ignoredWorkspacesManifest = this.getListedWorkspaces()
      .filter(name => name.startsWith('!'))
      .map(name => name.replace(/^!/, ''));
    return [...ignoredWorkspacesManifest, ...this.getIgnoredWorkspaces()];
  }

  private getConfiguredWorkspaceKeys() {
    const initialWorkspaces = this.rawConfig?.workspaces
      ? Object.keys(this.rawConfig.workspaces)
      : [ROOT_WORKSPACE_NAME];
    const ignoreWorkspaces = this.getIgnoredWorkspaces();
    return initialWorkspaces.filter(workspaceName => !ignoreWorkspaces.includes(workspaceName));
  }

  private getAdditionalWorkspaceNames() {
    const isIgnored = picomatch(this.ignoredWorkspacePatterns);
    // A pattern key is left to mapWorkspaces, which globs it for manifests like the package manager's patterns
    const isAdditional = (key: string) => key !== ROOT_WORKSPACE_NAME && (key.includes('*') || !isIgnored(key));
    return new Set(this.getConfiguredWorkspaceKeys().filter(isAdditional));
  }

  private getAvailableWorkspaceNames(names: Iterable<string>) {
    const availableWorkspaceNames = [];
    const [ignore, patterns] = partition(this.ignoredWorkspacePatterns, pattern => pattern.startsWith('!'));
    const ignoreSliced = ignore.map(pattern => pattern.slice(1));
    const isIgnored = picomatch(patterns, { ignore: ignoreSliced });
    for (const name of names) {
      if (!isIgnored(name)) {
        availableWorkspaceNames.push(name);
      }
    }
    return availableWorkspaceNames;
  }

  private getIncludedWorkspaces() {
    const selectedWorkspaces = this.selectedWorkspaces;

    const isAncestor = (name: string, ancestor: string) =>
      ancestor !== name && (ancestor === ROOT_WORKSPACE_NAME || name.startsWith(`${ancestor}/`));

    const getAncestors = (name: string) => this.availableWorkspaceNames.filter(a => isAncestor(name, a));

    const getAliases = (name: string, ancestors: string[]) => {
      const aliases = new Map<string, string>();
      for (const workspaceName of ancestors.toSorted(byPathDepth).concat(name)) {
        const pkg = this.workspacePackages.get(workspaceName);
        if (pkg) for (const [alias, pkgName] of pkg.aliases) aliases.set(alias, pkgName);
      }
      return aliases;
    };

    const workspaceNames = selectedWorkspaces
      ? Array.from(selectedWorkspaces).flatMap(name => [...getAncestors(name), name])
      : this.availableWorkspaceNames;

    const ws = new Set(selectedWorkspaces && this.isStrict ? selectedWorkspaces : workspaceNames);

    if (selectedWorkspaces && !this.isStrict) {
      const graph = this.workspaceGraph;
      const initialWorkspaceDirs = new Set(workspaceNames.map(name => join(this.cwd, name)));
      const includedWorkspaceDirs = new Set(initialWorkspaceDirs);
      const pendingWorkspaceDirs = [...initialWorkspaceDirs];

      for (let index = 0; index < pendingWorkspaceDirs.length; index++) {
        const dependencies = graph.get(pendingWorkspaceDirs[index]);
        if (!dependencies) continue;
        for (const dependency of dependencies) {
          if (!graph.has(dependency) || includedWorkspaceDirs.has(dependency)) continue;
          includedWorkspaceDirs.add(dependency);
          pendingWorkspaceDirs.push(dependency);
        }
      }

      for (const [dir, dependencies] of graph) {
        for (const dependency of dependencies) {
          if (!initialWorkspaceDirs.has(dependency)) continue;
          includedWorkspaceDirs.add(dir);
          break;
        }
      }

      for (const dir of includedWorkspaceDirs) ws.add(relative(this.cwd, dir));
    }

    return Array.from(ws)
      .sort(byPathDepth)
      .map((name): Workspace => {
        const dir = join(this.cwd, name);
        const pkg = this.workspacePackages.get(name);
        const pkgName = pkg?.pkgName ?? `KNIP_ADDED_${name}`;
        const manifestPath = pkg?.manifestPath ?? join(dir, 'package.json');
        const manifestStr = pkg?.manifestStr ?? '';
        const workspaceConfig = this.getWorkspaceConfig(name);
        const ignoreMembers = workspaceConfig.ignoreMembers?.map(toRegexOrString) ?? [];
        const ancestors = getAncestors(name);
        return {
          name,
          pkgName,
          dir,
          config: this.getConfigForWorkspace(name),
          ancestors,
          aliases: getAliases(name, ancestors),
          manifestPath,
          manifestStr,
          ignoreMembers,
          configKey: this.getConfigKey(name),
        };
      });
  }

  public getManifestForWorkspace(name: string) {
    return this.workspacePackages.get(name)?.manifest;
  }

  private getDescendentWorkspaces(name: string) {
    const prefix = `${name}/`;
    return this.availableWorkspaceNames.filter(
      workspaceName => workspaceName !== name && (name === ROOT_WORKSPACE_NAME || workspaceName.startsWith(prefix))
    );
  }

  public getIgnoredWorkspacesFor(name: string) {
    return this.ignoredWorkspacePatterns.filter(
      workspaceName => workspaceName !== name && (name === ROOT_WORKSPACE_NAME || workspaceName.startsWith(name))
    );
  }

  public createIgnoredWorkspaceMatcher(name: string) {
    const ignored: string[] = [];
    const excepted: string[] = [];
    for (const pattern of this.ignoredWorkspacePatterns) {
      if (pattern.startsWith('!')) excepted.push(pattern.slice(1));
      else if (pattern !== name && (name === ROOT_WORKSPACE_NAME || pattern.startsWith(name))) ignored.push(pattern);
    }
    if (ignored.length === 0) return () => false;
    const isIgnored = picomatch(ignored, { dot: true });
    const isExcepted = picomatch(excepted, { dot: true });
    return (filePath: string) => {
      let isMatch = false;
      for (let dir = dirname(relative(this.cwd, filePath)); dir !== '.' && dir !== '/'; dir = dirname(dir)) {
        if (isExcepted(dir)) return false;
        if (isIgnored(dir)) isMatch = true;
        if (isMatch && this.workspacePackages.has(dir)) break;
      }
      return isMatch;
    };
  }

  public getNegatedWorkspacePatterns(name: string) {
    const descendentWorkspaces = this.getDescendentWorkspaces(name);
    const prefix = `${name}/`;
    const ignoredWorkspaces = this.getIgnoredWorkspacesFor(name);
    return [...ignoredWorkspaces, ...descendentWorkspaces].map(
      workspaceName => `!${workspaceName.startsWith(prefix) ? workspaceName.slice(prefix.length) : workspaceName}`
    );
  }

  public countWorkspacesForConfigKey(configKey: string) {
    let count = 0;
    for (const workspace of this.workspacesByDir.values()) if (workspace.configKey === configKey) count++;
    return count;
  }

  private getConfigKey(workspaceName: string) {
    if (workspaceName === ROOT_WORKSPACE_NAME) {
      const workspaces = this.rawConfig?.workspaces;
      return workspaces && ROOT_WORKSPACE_NAME in workspaces ? ROOT_WORKSPACE_NAME : undefined;
    }
    const key = this.getConfigKeyForWorkspace(workspaceName);
    return key !== workspaceName ? key : undefined;
  }

  private getConfigKeyForWorkspace(workspaceName: string) {
    if (!this.configKeyByWorkspace.has(workspaceName)) {
      this.configKeyMatchers ??= this.getConfiguredWorkspaceKeys()
        .sort(byPathDepth)
        .reverse()
        .map(key => ({ key, isMatch: picomatch(key) }));
      const key = this.configKeyMatchers.find(({ isMatch }) => isMatch(workspaceName))?.key;
      this.configKeyByWorkspace.set(workspaceName, key);
    }
    return this.configKeyByWorkspace.get(workspaceName);
  }

  private getSelectedWorkspaces() {
    if (!this.workspace) return;
    const workspaceSelectors = Array.isArray(this.workspace) ? this.workspace : [this.workspace];
    return selectWorkspaces(workspaceSelectors, this.cwd, this.workspacePackages, this.availableWorkspaceNames);
  }

  public getWorkspaceConfig(workspaceName: string) {
    const key = this.getConfigKeyForWorkspace(workspaceName);
    if (!key) return {};
    const workspaces = this.rawConfig?.workspaces ?? {};
    if (key === ROOT_WORKSPACE_NAME && !(ROOT_WORKSPACE_NAME in workspaces)) return this.rawConfig ?? {};
    return workspaces[key] ?? {};
  }

  public getIgnores(workspaceName: string) {
    const workspaceConfig = this.getWorkspaceConfig(workspaceName);
    const configKey = this.getConfigKey(workspaceName);
    const ignoreBinaries = toIgnoreItems(workspaceConfig.ignoreBinaries, configKey);
    const ignoreDependencies = toIgnoreItems(workspaceConfig.ignoreDependencies, configKey);
    const ignoreUnresolved = toIgnoreItems(workspaceConfig.ignoreUnresolved, configKey);
    if (workspaceName === ROOT_WORKSPACE_NAME && this.rawConfig && workspaceConfig !== this.rawConfig) {
      ignoreBinaries.push(...toIgnoreItems(this.rawConfig.ignoreBinaries));
      ignoreDependencies.push(...toIgnoreItems(this.rawConfig.ignoreDependencies));
      ignoreUnresolved.push(...toIgnoreItems(this.rawConfig.ignoreUnresolved));
    }
    return { ignoreBinaries, ignoreDependencies, ignoreUnresolved };
  }

  public getIgnoreIssues() {
    const ignoreIssues: IgnoreIssues = { ...this.config.ignoreIssues };
    for (const name of this.availableWorkspaceNames) {
      if (name === ROOT_WORKSPACE_NAME) continue;
      const workspaceIgnoreIssues = this.getWorkspaceConfig(name).ignoreIssues;
      if (!workspaceIgnoreIssues) continue;
      for (const [pattern, issueTypes] of Object.entries(workspaceIgnoreIssues)) {
        const id = prependDirToPattern(name, pattern);
        ignoreIssues[id] = ignoreIssues[id] ? [...ignoreIssues[id], ...issueTypes] : issueTypes;
      }
    }
    return ignoreIssues;
  }

  public getConfigForWorkspace(workspaceName: string, extensions?: string[]) {
    const baseConfig = getDefaultWorkspaceConfig(extensions);
    const workspaceConfig = this.getWorkspaceConfig(workspaceName);

    const entry = workspaceConfig.entry ? arrayify(workspaceConfig.entry) : baseConfig.entry;
    const project = workspaceConfig.project ? arrayify(workspaceConfig.project) : baseConfig.project;
    const paths = workspaceConfig.paths ?? {};
    const ignore = arrayify(workspaceConfig.ignore);
    const ignoreFiles = arrayify(workspaceConfig.ignoreFiles);
    const ignoreGlobalBinaries = workspaceConfig.ignoreGlobalBinaries ?? this.config.ignoreGlobalBinaries;
    const ignoreExportsUsedInFile = workspaceConfig.ignoreExportsUsedInFile ?? this.config.ignoreExportsUsedInFile;
    const isIncludeEntryExports = workspaceConfig.includeEntryExports ?? this.config.isIncludeEntryExports;
    const isIncludeExportsUsedInSignatures =
      !(this.isStrict && this.selectedWorkspaces) &&
      (workspaceConfig.includeExportsUsedInSignatures ??
        (this.config.isIncludeExportsUsedInSignatures &&
          (this.availableWorkspaceNames.length === 1 ||
            Boolean(this.getManifestForWorkspace(workspaceName)?.private))));
    const isIncludeSubpathExports =
      !(this.isStrict && this.selectedWorkspaces) &&
      (workspaceConfig.includeSubpathExports ?? this.config.isIncludeSubpathExports);

    const plugins: Partial<PluginsConfiguration> = {};

    for (const [pluginName, pluginConfig] of Object.entries(this.config.rootPluginConfigs)) {
      if (typeof pluginConfig !== 'undefined') plugins[pluginName as PluginName] = pluginConfig;
    }

    for (const [pluginName, pluginConfig] of Object.entries(workspaceConfig)) {
      if (isPluginName(pluginName) && pluginConfig !== undefined) {
        plugins[pluginName] = normalizePluginConfig(pluginConfig as RawPluginConfiguration);
      }
    }

    return {
      entry,
      project,
      paths,
      ignore,
      ignoreFiles,
      ignoreGlobalBinaries,
      ignoreExportsUsedInFile,
      isIncludeEntryExports,
      isIncludeExportsUsedInSignatures,
      isIncludeSubpathExports,
      ...plugins,
    };
  }

  public isWorkspacePackageName(packageName: string) {
    return this.availableWorkspacePkgNames.has(packageName) || this.workspaceAliasNames.has(packageName);
  }

  public findWorkspaceByPackageName(packageName: string, filePath: string) {
    const workspace = this.workspacesByPkgName.get(packageName);
    if (workspace || !this.workspaceAliasNames.has(packageName)) return workspace;
    const pkgName = this.findWorkspaceByFilePath(filePath)?.aliases.get(packageName);
    if (pkgName) return this.workspacesByPkgName.get(pkgName);
  }

  public findWorkspaceByFilePath(filePath: string) {
    if (this.workspaceByFileCache.has(filePath)) return this.workspaceByFileCache.get(filePath);
    let workspace: Workspace | undefined;
    for (let end = filePath.lastIndexOf('/'); end > 0; end = filePath.lastIndexOf('/', end - 1)) {
      const dir = filePath.slice(0, end);
      if (this.workspaceGraph.has(dir)) {
        workspace = this.workspacesByDir.get(dir);
        break;
      }
    }
    this.workspaceByFileCache.set(filePath, workspace);
    return workspace;
  }

  public getUnusedIgnoredWorkspaces() {
    const ignoredWorkspaceNames = this.config.ignoreWorkspaces.map(removeProductionSuffix);
    const matchesWorkspace = (pattern: string) => {
      for (const name of this.workspacePackages.keys()) if (picomatch.isMatch(name, pattern)) return true;
      for (const name of this.additionalWorkspaceNames) if (picomatch.isMatch(name, pattern)) return true;
      return false;
    };
    return ignoredWorkspaceNames
      .filter(ignoredWorkspaceName => !matchesWorkspace(ignoredWorkspaceName))
      .filter(ignoredWorkspaceName => {
        const dir = join(this.cwd, ignoredWorkspaceName);
        return !isDirectory(dir) || isFile(dir, 'package.json');
      });
  }

  public getUnusedConfiguredWorkspaces() {
    if (!this.rawConfig?.workspaces) return [];
    const unused: string[] = [];
    for (const key of Object.keys(this.rawConfig.workspaces)) {
      if (key.includes('*')) {
        const isMatch = picomatch(key);
        let isUsed = false;
        for (const name of this.workspacePackages.keys()) {
          if (isMatch(name)) {
            isUsed = true;
            break;
          }
        }
        if (!isUsed) unused.push(key);
      } else if (!this.workspacePackages.has(key)) {
        unused.push(key);
      }
    }
    return unused;
  }
}
