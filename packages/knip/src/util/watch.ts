import type { ConfigurationChief } from '../ConfigurationChief.ts';
import type { SubpathReferences } from '../graph/SubpathReferences.ts';
import { invalidateCache } from '../graph-explorer/cache.ts';
import type { CollectorIssues, IssueCollector } from '../IssueCollector.ts';
import type { ProjectPrincipal } from '../ProjectPrincipal.ts';
import type { ConfigurationFiles } from '../session/configuration.ts';
import { getFileTopology, hasSameTopology, isIncrementalFile } from '../session/incremental.ts';
import type { ModuleGraph } from '../types/module-graph.ts';
import type { ApplyResult } from '../types/suppressions.ts';
import type { MainOptions } from './create-options.ts';
import { debugLog } from './debug.ts';
import { resetGlobs } from './glob.ts';
import { updateImportMap } from './module-graph.ts';
import { toAbsolute, toRelative } from './path.ts';
import { clearModuleResolutionCaches } from '../typescript/resolve-module-names.ts';
import { clearResolverCache } from './resolve.ts';

export type WatchChange = {
  type: 'added' | 'deleted' | 'modified';
  filePath: string;
};

export type SessionHandler = ReturnType<typeof getSessionHandler>;

type SessionIssues = CollectorIssues & Partial<ApplyResult>;

type WatchOptions = {
  analyzedFiles: Set<string>;
  analyzeSourceFile: (filePath: string) => Promise<void>;
  subpathReferences: SubpathReferences;
  chief: ConfigurationChief;
  collector: IssueCollector;
  analyze: () => Promise<void>;
  principal: ProjectPrincipal;
  graph: ModuleGraph;
  configurationFiles?: ConfigurationFiles;
  isIgnored: (path: string) => boolean;
  transformIssues?: (issues: CollectorIssues) => SessionIssues;
  unreferencedFiles: Set<string>;
  entryPaths: Set<string>;
};

const createUpdate = (options: { startTime: number }) => {
  const duration = performance.now() - options.startTime;
  const mem = process.memoryUsage().heapUsed;
  return { duration, mem };
};

export const getSessionHandler = (
  options: MainOptions,
  {
    analyzedFiles,
    analyzeSourceFile,
    subpathReferences,
    chief,
    collector,
    analyze,
    principal,
    graph,
    configurationFiles,
    isIgnored,
    transformIssues,
    unreferencedFiles,
    entryPaths,
  }: WatchOptions
) => {
  const added = new Set<string>();
  const deleted = new Set<string>();
  const modified = new Set<string>();
  if (configurationFiles) principal.collectConfigurationImports(configurationFiles);

  const processFileChanges = async (changes: WatchChange[]) => {
    const startTime = performance.now();
    let hasRelevantChanges = false;
    const configurationChange = configurationFiles?.getChange(changes, options.cwd);
    if (configurationChange) throw configurationChange;
    resetGlobs(options.cwd, options.gitignore);

    for (const change of changes) {
      const filePath = toAbsolute(change.filePath, options.cwd);
      const relativePath = toRelative(change.filePath, options.cwd);

      if (isIgnored(filePath)) {
        debugLog('*', `ignoring ${change.type} ${relativePath}`);
        continue;
      }

      const workspace = chief.findWorkspaceByFilePath(filePath);
      if (!workspace) continue;
      hasRelevantChanges = true;

      switch (change.type) {
        case 'added':
          principal.addProjectPath(filePath);
          deleted.delete(filePath);
          if (principal.projectPaths.has(filePath)) added.add(filePath);
          debugLog(workspace.name, `Watcher: + ${relativePath}`);
          break;
        case 'deleted':
          deleted.add(filePath);
          added.delete(filePath);
          analyzedFiles.delete(filePath);
          subpathReferences.release(filePath);
          principal.removeProjectPath(filePath);
          debugLog(workspace.name, `Watcher: - ${relativePath}`);
          break;
        default: {
          if (!principal.fileManager.hasChanged(filePath)) {
            debugLog(workspace.name, `Watcher: = ${relativePath}`);
            continue;
          }
          modified.add(filePath);
          subpathReferences.release(filePath);
          debugLog(workspace.name, `Watcher: ± ${relativePath}`);
          break;
        }
      }

      principal.invalidateFile(filePath);
    }

    if (!hasRelevantChanges || (added.size === 0 && deleted.size === 0 && modified.size === 0)) return;

    let incremental = added.size === 0 && deleted.size === 0;
    if (incremental) {
      for (const filePath of modified) {
        const file = graph.get(filePath);
        if (!file || !analyzedFiles.has(filePath) || !isIncrementalFile(file)) {
          incremental = false;
          break;
        }
      }
    }
    if (incremental) {
      for (const filePath of modified) {
        const file = graph.get(filePath);
        if (!file) {
          incremental = false;
          break;
        }
        const before = getFileTopology(file);
        await analyzeSourceFile(filePath);
        if (!hasSameTopology(before, file)) {
          incremental = false;
          break;
        }
      }
    }
    if (incremental) {
      invalidateCache(graph, true);
      collector.purge();
    } else {
      clearResolverCache();
      clearModuleResolutionCaches();
      if (added.size > 0 || deleted.size > 0) principal.markResolutionPathsChanged(added, deleted);
      invalidateCache(graph);

      subpathReferences.reset();
      const filePaths = await principal.getUsedResolvedFiles((specifier, filePath, importedFilePath) =>
        subpathReferences.add(specifier, filePath, importedFilePath)
      );

      const cachedUnusedFiles = collector.purge();

      for (const filePath of added) cachedUnusedFiles.add(filePath);
      for (const filePath of deleted) cachedUnusedFiles.delete(filePath);

      if (added.size > 0 || deleted.size > 0) {
        for (const filePath of graph.keys()) {
          if (!filePaths.has(filePath)) {
            analyzedFiles.delete(filePath);
            const workspace = chief.findWorkspaceByFilePath(filePath);
            if (workspace && principal.projectPaths.has(filePath)) cachedUnusedFiles.add(filePath);
          }
        }
        graph.clear();
        for (const filePath of filePaths) {
          const workspace = chief.findWorkspaceByFilePath(filePath);
          if (workspace) {
            await analyzeSourceFile(filePath);
          }
        }
        principal.clearResolutionChanges(filePaths);
      } else {
        for (const [filePath, file] of graph) {
          if (filePaths.has(filePath)) {
            file.importedBy = undefined;
          } else {
            graph.delete(filePath);
            analyzedFiles.delete(filePath);
            const workspace = chief.findWorkspaceByFilePath(filePath);
            if (workspace && principal.projectPaths.has(filePath)) cachedUnusedFiles.add(filePath);
          }
        }

        for (const filePath of filePaths) {
          if (!graph.has(filePath) || !analyzedFiles.has(filePath)) {
            const workspace = chief.findWorkspaceByFilePath(filePath);
            if (workspace) {
              await analyzeSourceFile(filePath);
            }
          }
        }

        for (const filePath of modified) {
          if (!cachedUnusedFiles.has(filePath)) {
            const workspace = chief.findWorkspaceByFilePath(filePath);
            if (workspace) {
              if (principal.projectPaths.has(filePath) || graph.has(filePath)) {
                await analyzeSourceFile(filePath);
              }
            }
          }
        }

        for (const filePath of filePaths) {
          const file = graph.get(filePath);
          if (file?.internalImportCache) updateImportMap(file, file.internalImportCache, graph);
        }
      }

      const unusedFiles = [...cachedUnusedFiles].filter(filePath => !analyzedFiles.has(filePath));
      unreferencedFiles.clear();
      for (const filePath of unusedFiles) unreferencedFiles.add(filePath);
    }

    for (const issue of collector.getRetainedIssues()) collector.addIssue(issue);
    await analyze();

    principal.clearResolutionChanges();
    added.clear();
    deleted.clear();
    modified.clear();

    return createUpdate({ startTime });
  };

  const clearSourceText = () => {
    principal.fileManager.sourceTextCache.clear();
    principal.clearResolutionChanges();
  };
  let pending = Promise.resolve();
  const handleFileChanges = (changes: WatchChange[]) => {
    const update = pending.then(() => processFileChanges(changes));
    pending = update.then(clearSourceText, clearSourceText);
    return update;
  };

  const getIssues = (): SessionIssues => {
    const issues = collector.getIssues();
    return transformIssues ? transformIssues(issues) : issues;
  };

  const getEntryPaths = () => entryPaths;

  const getGraph = () => graph;

  return { handleFileChanges, getEntryPaths, getGraph, getIssues, configurationFiles };
};
