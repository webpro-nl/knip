import { createScriptParserContext } from './binaries/create-script-parser-context.ts';
import { _getInputsFromScripts } from './binaries/index.ts';
import { CatalogCounselor } from './CatalogCounselor.ts';
import { ConfigurationChief } from './ConfigurationChief.ts';
import { ConsoleStreamer } from './ConsoleStreamer.ts';
import { DependencyDeputy } from './DependencyDeputy.ts';
import { analyze } from './graph/analyze.ts';
import { build } from './graph/build.ts';
import { SubpathReferences } from './graph/SubpathReferences.ts';
import { type CollectorIssues, IssueCollector } from './IssueCollector.ts';
import { ProjectPrincipal } from './ProjectPrincipal.ts';
import type { MainOptions } from './util/create-options.ts';
import { debugLogObject } from './util/debug.ts';
import { isGitIgnored, resetGlobs } from './util/glob.ts';
import { isCatalog } from './util/input.ts';
import { initIssues } from './util/issue-initializers.ts';
import { createManifest } from './util/package-json.ts';
import {
  applySuppressionsToResults,
  cloneIssues,
  keepSuppressedReExports,
  _readAndApplySuppressions,
} from './util/suppressions.ts';
import { getModuleSourcePathHandler, getWorkspacePackageTargetHandler } from './util/to-source-path.ts';
import { clearResolverCache } from './util/resolve.ts';
import { getSessionHandler, type SessionHandler } from './util/watch.ts';

export type Results = Awaited<ReturnType<typeof run>>['results'];

export const run = async (options: MainOptions) => {
  const { cache, getGitignore } = resetGlobs(
    options.cwd,
    options.gitignore,
    options.isCache ? options.cacheLocation : undefined
  );
  debugLogObject('*', 'Unresolved configuration', options);
  debugLogObject('*', 'Included issue types', options.includedIssueTypes);

  clearResolverCache();

  const chief = new ConfigurationChief(options);
  const deputy = new DependencyDeputy(options);
  const streamer = new ConsoleStreamer(options);
  const collector = new IssueCollector(options);
  const counselor = new CatalogCounselor(options);

  streamer.cast('Reading workspace configuration');

  const workspaces = await chief.getWorkspaces();
  const includedWorkspaceNames = new Set(workspaces.map(workspace => workspace.name));
  const scriptParserContext = createScriptParserContext(chief);
  const { rootManifest, getManifest } = scriptParserContext;

  const availableWorkspaceNames = new Set(chief.availableWorkspaceNames);
  for (const [name, workspace] of chief.workspacePackages) {
    counselor.addWorkspace(workspace, availableWorkspaceNames.has(name));
    if (includedWorkspaceNames.has(name)) continue;

    const manifest = createManifest(workspace.manifest);
    const inputs = _getInputsFromScripts(Object.values(manifest.scripts ?? {}), {
      cwd: workspace.dir,
      rootCwd: options.cwd,
      containingFilePath: workspace.manifestPath,
      manifest,
      rootManifest,
      getManifest,
    });
    for (const input of inputs) {
      if (isCatalog(input)) {
        counselor.addReference({ catalogName: input.catalogName, packageName: input.specifier });
      }
    }
  }
  const toSourceFilePath = getModuleSourcePathHandler(chief);
  const findWorkspacePackageTarget = getWorkspacePackageTargetHandler(chief);
  const principal = new ProjectPrincipal(
    options,
    toSourceFilePath,
    findWorkspacePackageTarget,
    filePath => chief.findWorkspaceByFilePath(filePath)?.name
  );
  const subpathReferences = new SubpathReferences({
    chief,
    principal,
    workspaces,
    findWorkspacePackageTarget,
  });

  collector.setWorkspaceFilter(chief.workspaceFilePathFilter);
  collector.setSelectedWorkspaces(chief.selectedWorkspaces);
  collector.setIgnoreIssues(chief.getIgnoreIssues());

  debugLogObject('*', 'Included workspaces', () => workspaces.map(w => w.pkgName));
  debugLogObject('*', 'Included workspace configs', () =>
    workspaces.map(w => ({ pkgName: w.pkgName, name: w.name, config: w.config, ancestors: w.ancestors }))
  );

  const {
    graph,
    entryPaths,
    analyzedFiles,
    unreferencedFiles,
    analyzeSourceFile,
    enabledPluginsStore,
    configurationFiles,
  } = await build({
    chief,
    collector,
    counselor,
    deputy,
    principal,
    scriptParserContext,
    streamer,
    subpathReferences,
    workspaces,
    options,
  });

  const reAnalyze = await analyze({
    analyzedFiles,
    counselor,
    chief,
    collector,
    deputy,
    entryPaths,
    graph,
    principal,
    streamer,
    subpathReferences,
    unreferencedFiles,
    options,
  });

  const collected = collector.getIssues();
  let { issues, counters } = collected;
  const { tagHints, configurationHints, hasConfigLoadErrors } = collected;
  if (options.isSession) {
    issues = cloneIssues(issues);
    counters = { ...counters };
  }
  const suppressionsState = await _readAndApplySuppressions(issues, counters, options);
  if ((options.isFix || options.isSession) && suppressionsState)
    keepSuppressedReExports(issues, suppressionsState.suppressedIssues, graph, entryPaths);
  const transformIssues =
    options.isSession && suppressionsState
      ? (collected: CollectorIssues) => {
          const issues = cloneIssues(collected.issues);
          const counters = { ...collected.counters };
          const { suppressedIssues, suppressedCount } = applySuppressionsToResults(
            issues,
            counters,
            suppressionsState.suppressions,
            options
          );
          keepSuppressedReExports(issues, suppressedIssues, graph, entryPaths);
          return { ...collected, issues, counters, suppressedIssues, suppressedCount };
        }
      : undefined;

  let session: SessionHandler | undefined;

  if (options.isSession) {
    if (configurationFiles && getGitignore) {
      const gitignore = getGitignore(options.cwd);
      const { paths } = configurationFiles;
      const inputs = { directories: new Set<string>(), files: paths, missing: paths };
      gitignore.collectInputs(inputs, [gitignore.dir(options.cwd)]);
    }
    const isIgnored = (filePath: string) =>
      (!!options.cacheLocation && filePath.startsWith(options.cacheLocation)) ||
      filePath.includes('/.git/') ||
      isGitIgnored(filePath);

    session = getSessionHandler(options, {
      analyzedFiles,
      analyzeSourceFile,
      subpathReferences,
      chief,
      collector,
      analyze: reAnalyze,
      principal,
      graph,
      configurationFiles,
      isIgnored,
      transformIssues,
      unreferencedFiles,
      entryPaths,
    });
  }

  if (!options.isWatch) streamer.clear();
  cache?.flush();

  const manifestPaths = new Set<string>();
  for (const workspace of chief.workspacesByDir.values()) manifestPaths.add(workspace.manifestPath);

  return {
    results: {
      issues,
      counters,
      tagHints,
      configurationHints,
      hasConfigLoadErrors,
      selectedWorkspaces: chief.selectedWorkspaces ? Array.from(chief.selectedWorkspaces) : undefined,
      includedWorkspaceDirs: Array.from(chief.workspacesByDir.keys()),
      enabledPlugins: Object.fromEntries(enabledPluginsStore),
      suppressedIssues: suppressionsState?.suppressedIssues ?? initIssues(),
      suppressedCount: suppressionsState?.suppressedCount ?? 0,
    },
    suppressionsState,
    scope: {
      workspaceFilePathFilter: chief.workspaceFilePathFilter,
      isConsidered: (filePath: string) =>
        analyzedFiles.has(filePath) || unreferencedFiles.has(filePath) || manifestPaths.has(filePath),
    },
    session,
    streamer,
  };
};
