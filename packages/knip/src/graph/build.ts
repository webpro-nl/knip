import { _getInputsFromScripts } from '../binaries/index.ts';
import type { ScriptParserContext } from '../binaries/create-script-parser-context.ts';
import type { CatalogCounselor } from '../CatalogCounselor.ts';
import { isDefaultPattern, type ConfigurationChief, type Workspace } from '../ConfigurationChief.ts';
import type { ConsoleStreamer } from '../ConsoleStreamer.ts';
import { getIncludedCompilers, normalizeCompilerExtension } from '../compilers/index.ts';
import type { Compilers } from '../compilers/types.ts';
import { DEFAULT_EXTENSIONS, FOREIGN_FILE_EXTENSIONS, IS_DTS, ROOT_WORKSPACE_NAME } from '../constants.ts';
import type { DependencyDeputy } from '../DependencyDeputy.ts';
import type { IssueCollector } from '../IssueCollector.ts';
import type { ProjectPrincipal } from '../ProjectPrincipal.ts';
import type { GetImportsAndExportsOptions, RegisterCompiler } from '../types/config.ts';
import type { Issue } from '../types/issues.ts';
import type { FileNode, Import, ModuleGraph } from '../types/module-graph.ts';
import type { PluginName } from '../types/PluginNames.ts';
import { partition } from '../util/array.ts';
import { createInputHandler, type ExternalRefsFromInputs } from '../util/create-input-handler.ts';
import type { MainOptions } from '../util/create-options.ts';
import { ConfigurationFiles } from '../session/configuration.ts';
import { debugLog, debugLogArray } from '../util/debug.ts';
import { existsSync } from 'node:fs';
import picomatch from 'picomatch';
import { isDynamicPattern } from 'globster';
import { tryRealpath } from '../util/fs.ts';
import { createManifest } from '../util/package-json.ts';
import {
  _glob,
  _syncGlob,
  expandIgnorePatterns,
  isGitIgnored,
  prependDirToPattern as prependDir,
  rebasePattern,
  removeProductionSuffix,
} from '../util/glob.ts';
import {
  type Input,
  isAlias,
  isCatalog,
  isConfig,
  isDeferResolveEntry,
  isEntry,
  isIgnore,
  isProductionEntry,
  isProject,
  toEntryPath,
  toDependency,
  toEntry,
} from '../util/input.ts';
import { isAmbientDeclarationFile } from '../typescript/ast-nodes.ts';
import { resolveImportGlobs } from '../typescript/glob-imports.ts';
import { createPublishedTypeDependencyAnalyzer } from '../typescript/get-published-type-dependencies.ts';
import { loadTSConfig } from '../util/load-tsconfig.ts';
import { createFileNode, updateImportMap } from '../util/module-graph.ts';
import { getPackageNameFromModuleSpecifier, isStartsLikePackageName, sanitizeSpecifier } from '../util/modules.ts';
import { perfObserver, timerify } from '../util/Performance.ts';
import { getEntrySpecifiersFromManifest, getManifestImportDependencies } from '../util/package-json.ts';
import { dirname, extname, isAbsolute, isInNodeModules, isInternal, join, relative, toAbsolute } from '../util/path.ts';
import { extensionAlias } from '../util/resolve.ts';
import { augmentWorkspace, getToSourcePathsHandler, toSourceMappedSpecifiers } from '../util/to-source-path.ts';
import { WorkspaceWorker } from '../WorkspaceWorker.ts';
import type { SubpathReferences } from './SubpathReferences.ts';

interface BuildOptions {
  chief: ConfigurationChief;
  collector: IssueCollector;
  counselor: CatalogCounselor;
  deputy: DependencyDeputy;
  principal: ProjectPrincipal;
  scriptParserContext: ScriptParserContext;
  streamer: ConsoleStreamer;
  subpathReferences: SubpathReferences;
  workspaces: Workspace[];
  options: MainOptions;
}

export const build = timerify(async function build({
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
}: BuildOptions) {
  const configFilesMap = new Map<string, Map<PluginName, Set<string>>>();
  const configurationFiles = options.isSession ? new ConfigurationFiles(options) : undefined;

  const enabledPluginsStore = new Map<string, string[]>();
  const registeredVisitorPlugins = new Set<string>();

  const toSourceFilePaths = getToSourcePathsHandler(chief);

  const addIssue = (issue: Issue) => collector.addIssue(issue) && options.isSession && collector.retainIssue(issue);

  const externalRefsFromInputs: ExternalRefsFromInputs | undefined = options.isSession ? new Map() : undefined;

  const resolveInput = createInputHandler(
    deputy,
    chief,
    addIssue,
    externalRefsFromInputs,
    options,
    principal.toSourceFilePath
  );
  const handleInput = (input: Input, workspace: Workspace, owner = workspace.manifestPath) => {
    subpathReferences.addInput(input, owner);
    return resolveInput(input, workspace);
  };
  const getPublishedTypeDependencies = options.isReportDependencies
    ? createPublishedTypeDependencyAnalyzer()
    : undefined;

  const { rootManifest, getManifest } = scriptParserContext;

  for (const workspace of workspaces) {
    const { name, dir, manifestPath, manifestStr } = workspace;
    const manifest = chief.getManifestForWorkspace(name);
    if (!manifest) continue;

    deputy.addWorkspace({
      name,
      dir,
      manifestPath,
      manifestStr,
      manifest,
      ...chief.getIgnores(name),
    });
  }

  if (!deputy.getWorkspaceManifest(ROOT_WORKSPACE_NAME)) deputy.setRootIgnores(chief.getIgnores(ROOT_WORKSPACE_NAME));

  deputy.setWorkspacePkgNames(chief.availableWorkspacePkgNames);

  collector.addIgnorePatterns(chief.config.ignore.map(id => ({ pattern: id, id })));
  collector.addIgnoreFilesPatterns(chief.config.ignoreFiles.map(id => ({ pattern: id, id })));

  if (options.configFilePath) {
    principal.addEntryPath(options.configFilePath, { skipExportsAnalysis: true });
  }

  const workspaceInputs = new Map<string, Input[]>();
  for (const { name } of workspaces) workspaceInputs.set(name, []);

  for (const specifier of options.preprocessorInputs) {
    const containingFilePath = options.configFilePath ?? join(options.cwd, 'package.json');
    const isLocal = isInternal(specifier);
    const input = isLocal
      ? toEntryPath(specifier, { containingFilePath })
      : toDependency(specifier, { containingFilePath, optional: true });
    // The negated production entry pattern only applies to its own workspace, so a local
    // preprocessor must be registered in the workspace holding it, not always in the root
    const owner = isLocal ? chief.findWorkspaceByFilePath(specifier)?.name : undefined;
    workspaceInputs.get(owner ?? ROOT_WORKSPACE_NAME)?.push(input);
  }

  for (const workspace of workspaces) {
    const { name, dir, ancestors, config: baseConfig, manifestPath: filePath } = workspace;

    streamer.cast('Analyzing workspace', name);

    const manifest = chief.getManifestForWorkspace(name);
    if (!manifest) continue;

    const dependencies = deputy.getDependencies(name);

    const tsConfigFilePath = join(dir, options.tsConfigFile ?? 'tsconfig.json');
    configurationFiles?.paths.add(filePath);
    configurationFiles?.paths.add(tsConfigFilePath);
    const {
      isFile,
      compilerOptions,
      fileNames,
      include,
      exclude,
      sourceMapPairs,
      paths: tsConfigPaths,
    } = await loadTSConfig(tsConfigFilePath, options.isUseTscFiles);
    const definitionPaths: string[] = [];
    const tscSourcePaths: string[] | undefined = options.isUseTscFiles && isFile ? [] : undefined;
    for (const filePath of fileNames) {
      if (IS_DTS.test(filePath)) definitionPaths.push(filePath);
      else tscSourcePaths?.push(filePath);
    }

    const worker = new WorkspaceWorker({
      name,
      dir,
      configKey: workspace.configKey,
      config: baseConfig,
      manifest,
      dependencies,
      allDependencies: deputy.getAllDependencies(name),
      rootManifest,
      handleInput: (input: Input) => handleInput(input, workspace),
      handleConfigLoadError: () => collector.addConfigLoadError(),
      findWorkspaceByFilePath: chief.findWorkspaceByFilePath.bind(chief),
      getManifest,
      negatedWorkspacePatterns: chief.getNegatedWorkspacePatterns(name),
      ignoredWorkspacePatterns: chief.getIgnoredWorkspacesFor(name),
      enabledPluginsInAncestors: ancestors.flatMap(ancestor => enabledPluginsStore.get(ancestor) ?? []),
      readRawFile: (filePath: string) => principal.fileManager.readRawFile(filePath) ?? '',
      configFilesMap,
      configurationFiles,
      options,
    });

    await worker.init();

    const compilers = getIncludedCompilers(chief.config.compilers, dependencies, dep =>
      deputy.addReferencedDependency(name, dep)
    );
    const registerCompiler: RegisterCompiler = ({ extension, compiler }) => {
      const ext = normalizeCompilerExtension(extension);
      if (compilers.has(ext)) return;
      compilers.set(ext, compiler);
    };
    const entryCompilers: Compilers = new Map();
    const registerEntryCompiler: RegisterCompiler = ({ extension, compiler }) => {
      entryCompilers.set(normalizeCompilerExtension(extension), compiler);
    };

    await worker.registerCompilers(registerCompiler, registerEntryCompiler);

    principal.addCompilers(name, compilers);
    const addWorkspaceEntry = (filePath: string, options?: { skipExportsAnalysis: boolean }) => {
      if (isInNodeModules(filePath)) return;
      if (!principal.hasAcceptedExtension(filePath)) {
        const compiler = entryCompilers.get(extname(filePath));
        if (!compiler) return;
        principal.fileManager.compilersByPath.set(filePath, compiler);
      }
      principal.recordEntryPath(filePath, options);
    };

    const extensions = [...compilers.keys()];
    const sourceExtensions = [...DEFAULT_EXTENSIONS, ...extensions];
    const extensionGlobStr = `.{${sourceExtensions.map(ext => ext.slice(1)).join(',')}}`;
    const config = chief.getConfigForWorkspace(name, extensions);
    worker.config = config;

    const pluginSourceMaps = await worker.resolveSourceMaps();
    augmentWorkspace(workspace, dir, isFile ? compilerOptions : undefined, [...pluginSourceMaps, ...sourceMapPairs]);

    const inputs = new Set(workspaceInputs.get(name));

    if (definitionPaths.length > 0) {
      debugLogArray(name, 'Definition paths', definitionPaths);
      for (const id of definitionPaths)
        inputs.add(toEntry(tryRealpath(id), { production: true, containingFilePath: tsConfigFilePath }));
    }

    const sharedGlobOptions = { cwd: options.cwd, dir, gitignore: options.gitignore };

    const fn = (id: string) => ({
      pattern: prependDir(name, id),
      id,
      workspaceName: name,
      configKey: workspace.configKey,
    });
    collector.addIgnorePatterns(config.ignore.map(fn));
    collector.addIgnoreFilesPatterns(config.ignoreFiles.map(fn));

    const entrySpecifiersFromManifest = getEntrySpecifiersFromManifest(manifest, config.isIncludeSubpathExports);

    if (getPublishedTypeDependencies && !manifest.private && !manifest.publishConfig?.directory) {
      for (const dependency of getPublishedTypeDependencies(workspace, manifest)) {
        const isHandled = deputy.maybeAddReferencedExternalDependency(workspace, dependency.packageName, {
          specifier: dependency.specifier,
          isTypeOnly: true,
          isResolved: dependency.isResolved,
          isPublishedType: true,
        });
        if (!isHandled) {
          addIssue({
            type: 'unlisted',
            filePath: dependency.containingFilePath,
            workspace: name,
            symbol: dependency.packageName,
            specifier: dependency.specifier,
            pos: dependency.pos,
            line: dependency.line,
            col: dependency.col,
            fixes: [],
          });
        }
      }
    }

    const sourceDirectoryFiles = new Map<string, ReadonlySet<string>>();
    const literalExtensions = extensions.every(ext => /^[.\w-]+$/.test(ext));
    const hasMappedSource = (pattern: string) => {
      const withExtensions = pattern.endsWith(extensionGlobStr);
      const stem = withExtensions ? pattern.slice(0, -extensionGlobStr.length) : pattern;
      if (!literalExtensions || !/^[\w@./ -]+$/.test(relative(dir, stem)))
        return _syncGlob({ patterns: [pattern], cwd: dir }).size > 0;
      const parent = dirname(pattern);
      let files = sourceDirectoryFiles.get(parent);
      if (!files) {
        files = _syncGlob({ patterns: [join(parent, '*'), join(parent, '.*')], cwd: dir });
        sourceDirectoryFiles.set(parent, files);
      }
      if (withExtensions) for (const ext of sourceExtensions) if (files.has(stem + ext)) return true;
      return files.has(pattern);
    };
    const label = 'entry paths from package.json';
    for (const filePath of toSourceFilePaths(
      entrySpecifiersFromManifest,
      dir,
      extensionGlobStr,
      label,
      hasMappedSource
    )) {
      inputs.add(toEntry(filePath, { production: true }));
    }
    const manifestPatterns: string[] = [];
    for (const identifier of entrySpecifiersFromManifest) {
      const abs = prependDir(dir, identifier);
      const mapped = toSourceMappedSpecifiers(workspace, abs, extensionGlobStr);
      manifestPatterns.push(abs, ...mapped);
      if (identifier.startsWith('!') || isGitIgnored(join(dir, identifier))) continue;
      if (!identifier.startsWith('.') && !identifier.startsWith('/')) {
        const packageName = getPackageNameFromModuleSpecifier(identifier);
        if (packageName && dependencies.has(packageName)) continue;
      }
      const hasWildcard = identifier.includes('*');
      const exists = hasWildcard
        ? _syncGlob({ patterns: [identifier, ...mapped], cwd: dir }).size > 0
        : existsSync(abs) || mapped.some(hasMappedSource);
      if (!exists) {
        collector.addConfigurationHint({ type: 'package-entry', filePath, identifier, workspaceName: name });
      }
    }

    for (const dep of getManifestImportDependencies(manifest)) deputy.addReferencedDependency(name, dep);

    principal.addPaths(config.paths, dir, dir);
    if (tsConfigPaths) principal.addPaths(tsConfigPaths, dir, dir);

    const inputsFromPlugins = await worker.runPlugins();
    for (const id of inputsFromPlugins) inputs.add(Object.assign(id, { skipExportsAnalysis: !id.allowIncludeExports }));
    enabledPluginsStore.set(name, worker.enabledPlugins);

    worker.registerVisitors({
      ctx: principal.pluginCtx,
      registerVisitor: visitors => principal.pluginVisitorObjects.push(visitors),
      registeredPlugins: registeredVisitorPlugins,
    });

    const DEFAULT_GROUP = 'default';
    // A plugin's own `**/` patterns are scoped to one workspace, as descendants have theirs. Patterns that name a path or
    // come from a config file, such as `stories` in Storybook, match as written: they glob apart from those negations
    const UNSCOPED_GROUP = worker.negatedWorkspacePatterns.length > 0 ? 'unscoped' : DEFAULT_GROUP;
    const scopedGroups = new Set<string>();
    type PatternMap = Map<string, Set<string>>;
    const createPatternMap = (): PatternMap => new Map([[DEFAULT_GROUP, new Set()]]);

    // Group → the base its patterns were resolved from, when that is not the workspace directory
    const groups = new Map<string, string | undefined>([
      [DEFAULT_GROUP, undefined],
      [UNSCOPED_GROUP, undefined],
    ]);
    const entryPatterns = createPatternMap();
    const entryPatternsSkipExports = createPatternMap();
    const productionPatterns = createPatternMap();
    const productionPatternsSkipExports = createPatternMap();
    const projectFilePatterns = new Set<string>();

    const addPattern = (map: PatternMap, group: string, pattern: string) => {
      let patterns = map.get(group);
      if (!patterns) map.set(group, (patterns = new Set()));
      patterns.add(pattern);
    };

    const toWorkspaceRelative = (path: string) => (isAbsolute(path) ? relative(dir, path) : path);

    const addEntryPattern = (map: PatternMap, input: Input) => {
      const base = input.dir;
      if (base && base !== dir) {
        const group = `${input.group ?? DEFAULT_GROUP}:${base}`;
        groups.set(group, base);
        addPattern(map, group, rebasePattern(input.specifier, base, dir));
      } else {
        const pattern = toWorkspaceRelative(input.specifier);
        const isFromConfigFile = input.containingFilePath && input.containingFilePath !== filePath;
        const isScoped = !isFromConfigFile && pattern.startsWith('**/');
        const group = input.group ?? (isScoped ? DEFAULT_GROUP : UNSCOPED_GROUP);
        if (isScoped) scopedGroups.add(group);
        addPattern(map, group, pattern);
        // The root runs first and also hands a pattern inside another workspace to it: in production mode a development
        // pattern only excludes files of the workspace that has it; a plugin's negations stay with the root
        const specifier = toAbsolute(input.specifier, dir);
        const owner = name === ROOT_WORKSPACE_NAME && !input.group && chief.findWorkspaceByFilePath(specifier);
        if (owner && owner !== workspace)
          workspaceInputs.get(owner.name)?.push({ ...input, specifier, dir: undefined });
      }
    };

    const isIgnoredWorkspace = chief.createIgnoredWorkspaceMatcher(name);

    for (const input of inputs) {
      if (input.group) groups.set(input.group, undefined);
      const specifier = input.specifier;
      if (input.isListed && (input.production || !options.isProduction) && !isDynamicPattern(specifier)) {
        const filePath = toAbsolute(removeProductionSuffix(specifier), dir);
        if (isGitIgnored(filePath)) {
          if (existsSync(filePath)) addWorkspaceEntry(filePath, { skipExportsAnalysis: true });
          continue;
        }
      }
      if (isCatalog(input)) {
        counselor.addReference({ catalogName: input.catalogName, packageName: specifier });
      } else if (isEntry(input)) {
        addEntryPattern(input.skipExportsAnalysis ? entryPatternsSkipExports : entryPatterns, input);
      } else if (isProductionEntry(input)) {
        addEntryPattern(input.skipExportsAnalysis ? productionPatternsSkipExports : productionPatterns, input);
      } else if (isProject(input)) {
        projectFilePatterns.add(toWorkspaceRelative(specifier));
      } else if (isAlias(input)) {
        principal.addPaths({ [input.specifier]: input.prefixes }, input.dir ?? dir, dir);
      } else if (isIgnore(input)) {
        if (input.issueType === 'dependencies' || input.issueType === 'unlisted') {
          deputy.addIgnoredDependencies(name, input.specifier);
        } else if (input.issueType === 'binaries') {
          deputy.addIgnoredBinaries(name, input.specifier);
        } else if (input.issueType === 'unresolved') {
          deputy.addIgnoredUnresolved(name, input.specifier);
        }
      } else if (!isConfig(input)) {
        const ws = (input.containingFilePath && chief.findWorkspaceByFilePath(input.containingFilePath)) || workspace;
        const resolvedFilePath = handleInput(input, ws);
        if (configurationFiles && !resolvedFilePath) {
          const abs = toAbsolute(specifier, input.dir ?? dirname(input.containingFilePath ?? filePath));
          configurationFiles.entryPaths.add(abs);
          for (const mapped of toSourceMappedSpecifiers(ws, abs, '')) configurationFiles.entryPaths.add(mapped);
        }
        if (resolvedFilePath) {
          configurationFiles?.entryPaths.add(resolvedFilePath);
          if (isDeferResolveEntry(input) && isIgnoredWorkspace(resolvedFilePath)) continue;
          if (options.isProduction && !input.production) {
            if (!input.optional) collector.addReferencedFile(resolvedFilePath);
          } else {
            addWorkspaceEntry(resolvedFilePath, { skipExportsAnalysis: input.skipExportsAnalysis ?? true });
          }
        }
      }
    }

    if (configurationFiles) {
      configurationFiles.addEntryPatterns(dir, manifestPatterns);
      configurationFiles.addEntryPatterns(dir, worker.getEntryFilePatterns());
      for (const map of [entryPatterns, entryPatternsSkipExports, productionPatterns, productionPatternsSkipExports])
        for (const patterns of map.values()) configurationFiles.addEntryPatterns(dir, patterns);
    }

    const developmentMatchers: Array<(filePath: string) => boolean> = [];
    if (options.isProduction) {
      const toPattern = (pattern: string) => {
        const id = removeProductionSuffix(pattern);
        return isAbsolute(id) ? relative(options.cwd, id) : join(name, id);
      };
      for (const map of [entryPatterns, entryPatternsSkipExports]) {
        for (const patterns of map.values()) {
          const [excluded, included] = partition(patterns, pattern => pattern.startsWith('!'));
          if (included.length === 0) continue;
          const ignore = expandIgnorePatterns(excluded.map(pattern => removeProductionSuffix(pattern.slice(1))));
          developmentMatchers.push(picomatch(included.map(toPattern), { ignore: ignore.map(toPattern), dot: true }));
        }
      }
    }
    const isDevelopmentPath = (path: string) => developmentMatchers.some(match => match(relative(options.cwd, path)));
    const productionPaths = (paths: ReadonlySet<string>) => {
      if (!developmentMatchers.length) return paths;
      const selected: string[] = [];
      for (const path of paths) if (!isDevelopmentPath(path)) selected.push(path);
      return selected;
    };

    const userEntryPatterns = options.isProduction
      ? worker.getProductionEntryFilePatterns()
      : worker.getEntryFilePatterns();
    const hasExplicitEntries = config.entry.some(pattern => !isDefaultPattern('entry', pattern));
    const userEntryPaths = _glob({
      ...sharedGlobOptions,
      patterns: userEntryPatterns,
      gitignore: !hasExplicitEntries,
      label: 'entry paths',
    });

    for (const [group, base] of groups) {
      {
        const patterns = worker.getPluginEntryFilePatterns(
          [...((!options.isProduction && entryPatterns.get(group)) || []), ...(productionPatterns.get(group) ?? [])],
          scopedGroups.has(group),
          base
        );
        const label = `entry paths from plugins${group !== DEFAULT_GROUP ? ` - ${group}` : ''}`;
        const pluginWorkspaceEntryPaths = _glob({ ...sharedGlobOptions, patterns, label });
        for (const filePath of productionPaths(pluginWorkspaceEntryPaths)) addWorkspaceEntry(filePath);
      }

      {
        const patterns = worker.getPluginEntryFilePatterns(
          [
            ...((!options.isProduction && entryPatternsSkipExports.get(group)) || []),
            ...(productionPatternsSkipExports.get(group) ?? []),
          ],
          scopedGroups.has(group),
          base
        );
        const label = `entry paths from plugins (ignore exports)${group !== DEFAULT_GROUP ? ` - ${group}` : ''}`;
        const pluginWorkspaceEntryPaths = _glob({ ...sharedGlobOptions, patterns, label });
        const entryOptions = { skipExportsAnalysis: true };
        for (const filePath of pluginWorkspaceEntryPaths) addWorkspaceEntry(filePath, entryOptions);
      }
    }

    if (!options.isProduction) {
      const includedPaths = config.isIncludeEntryExports
        ? new Set([...principal.entryPaths].filter(filePath => !principal.skipExportsAnalysis.has(filePath)))
        : principal.entryPaths;
      const hints = worker.getConfigurationHints('entry', userEntryPatterns, userEntryPaths, includedPaths);
      for (const hint of hints) collector.addConfigurationHint(hint);
    }

    const entryOptions = hasExplicitEntries ? { skipExportsAnalysis: false } : undefined;
    for (const filePath of productionPaths(userEntryPaths)) addWorkspaceEntry(filePath, entryOptions);

    if (tscSourcePaths) {
      debugLogArray(name, 'Using tsconfig files as project files', tscSourcePaths);
      for (const tscPath of tscSourcePaths) {
        const filePath = tryRealpath(tscPath);
        if (!isGitIgnored(filePath) && !isIgnoredWorkspace(filePath)) {
          principal.addProgramPath(filePath);
          principal.addProjectPath(filePath);
        }
      }
      if (extensions.length > 0) {
        const extPart = extensions.length === 1 ? extensions[0] : `.{${extensions.map(ext => ext.slice(1)).join(',')}}`;
        // include/exclude are relative to the tsconfig dir, which may differ from the workspace dir (--tsConfig)
        const tsConfigDir = relative(dir, dirname(tsConfigFilePath));
        const bases = include ? new Set(include.map(p => join(tsConfigDir, picomatch.scan(p).base))) : new Set(['']);
        const patterns = [
          ...Array.from(bases, base => join(base, `**/*${extPart}`)),
          ...(exclude?.map(p => `!${join(tsConfigDir, p)}`) ?? []),
        ];
        const compilerPaths = _glob({ ...sharedGlobOptions, patterns, label: 'compiler extension paths' });
        for (const compilerPath of compilerPaths) {
          if (!isIgnoredWorkspace(compilerPath)) principal.addProjectPath(compilerPath);
        }
      }
    } else {
      const patterns = options.isProduction
        ? worker.getProductionProjectFilePatterns()
        : worker.getProjectFilePatterns([
            ...(productionPatternsSkipExports.get(DEFAULT_GROUP) ?? []),
            ...((UNSCOPED_GROUP !== DEFAULT_GROUP && productionPatternsSkipExports.get(UNSCOPED_GROUP)) || []),
            ...projectFilePatterns,
            ...worker.getPluginProjectFilePatterns(),
          ]);
      const projectPaths = _glob({ ...sharedGlobOptions, patterns, label: 'project paths' });

      if (!options.isProduction) {
        const hints = worker.getConfigurationHints(
          'project',
          config.project,
          projectPaths,
          principal.projectPaths,
          new Set(extensions)
        );
        for (const hint of hints) collector.addConfigurationHint(hint);
      }

      for (const projectPath of projectPaths) {
        if (isDevelopmentPath(projectPath)) collector.addReferencedFile(projectPath);
        principal.addProjectPath(projectPath);
      }
    }

    worker.onDispose();
    perfObserver.addMemoryMark(name);
  }

  debugLog('*', `Created 1 principal for ${workspaces.length} workspaces`);

  const graph: ModuleGraph = new Map();
  const keepForwardImports =
    options.isCache || options.isSession || options.isWatch || options.isTrace || options.isReportCycles;
  const analyzedFiles = new Set<string>();
  const unreferencedFiles = new Set<string>();

  const analyzeOpts: GetImportsAndExportsOptions = {
    isFixExports: options.isFixUnusedExports,
    isFixTypes: options.isFixUnusedTypes,
    isReportExports: options.isReportExports,
    tags: options.tags,
  };

  const analyzeSourceFile = (
    filePath: string,
    sourceText: string,
    parseResult?: import('oxc-parser').ParseResult,
    cachedFile?: FileNode
  ) => {
    if (!options.isSession && analyzedFiles.has(filePath)) return;
    analyzedFiles.add(filePath);
    subpathReferences.release(filePath);

    const workspace = chief.findWorkspaceByFilePath(filePath);

    if (workspace) {
      const file = principal.analyzeSourceFile(
        filePath,
        sourceText,
        analyzeOpts,
        workspace.config.ignoreExportsUsedInFile,
        parseResult,
        cachedFile
      );

      const unresolvedImports = new Set<Import>();
      for (const unresolvedImport of file.imports.unresolved) {
        const { specifier } = unresolvedImport;

        if (specifier.startsWith('http')) continue;

        const sanitizedSpecifier = sanitizeSpecifier(specifier);
        if (isStartsLikePackageName(sanitizedSpecifier)) {
          file.imports.external.add({ ...unresolvedImport, specifier: sanitizedSpecifier });
          subpathReferences.add(sanitizedSpecifier, filePath);
        } else {
          const candidate = join(dirname(filePath), sanitizedSpecifier);
          const ext = extname(sanitizedSpecifier);
          const aliases = extensionAlias[ext];
          let isIgnored = isGitIgnored(candidate);
          if (!isIgnored && aliases) {
            const basePath = candidate.slice(0, -ext.length);
            for (const alias of aliases) {
              if (alias !== ext && isGitIgnored(basePath + alias)) {
                isIgnored = true;
                break;
              }
            }
          }
          if (!isIgnored && (!ext || (ext !== '.json' && !FOREIGN_FILE_EXTENSIONS.has(ext)))) {
            unresolvedImports.add(unresolvedImport);
          }
        }
      }

      for (const filePath of file.imports.programFiles) {
        const isIgnored = isGitIgnored(filePath);
        if (!isIgnored) principal.addProgramPath(filePath);
      }

      for (const filePath of file.imports.entryFiles) {
        const isIgnored = isGitIgnored(filePath);
        if (!isIgnored) principal.addEntryPath(filePath, { skipExportsAnalysis: true });
      }

      if (file.imports.subpathImports) {
        for (const [specifier, importedFilePath] of file.imports.subpathImports)
          subpathReferences.add(specifier, filePath, importedFilePath);
      }

      const wsDependencies = deputy.getDependencies(workspace.name);
      for (const _import of file.imports.imports) {
        if (!_import.filePath) continue;
        const packageName = getPackageNameFromModuleSpecifier(_import.specifier);
        if (!packageName) continue;
        const isWorkspace = chief.isWorkspacePackageName(packageName);
        if (isWorkspace || wsDependencies.has(packageName)) {
          file.imports.external.add({ ..._import, specifier: packageName });
          if (isWorkspace) subpathReferences.add(_import.specifier, filePath, _import.filePath);
        }
      }

      const manifest = chief.getManifestForWorkspace(workspace.name);
      if (manifest && file.scripts && file.scripts.size > 0) {
        const dependencies = deputy.getDependencies(workspace.name);
        const dir = dirname(filePath);
        const opts = {
          cwd: dir,
          manifestDir: workspace.dir,
          rootCwd: options.cwd,
          containingFilePath: filePath,
          dependencies,
          manifest: createManifest(manifest),
          rootManifest,
          getManifest,
        };
        const inputs = _getInputsFromScripts(file.scripts, opts);
        for (const input of inputs) {
          if (isCatalog(input)) {
            counselor.addReference({ catalogName: input.catalogName, packageName: input.specifier });
            continue;
          }
          input.containingFilePath ??= filePath;
          input.dir ??= dir;
          if (options.isProduction) input.production = true;
          if (input.type === 'entry' && isDynamicPattern(input.specifier)) {
            for (const entryPath of _syncGlob({ patterns: input.specifier, cwd: input.dir, gitignore: true })) {
              principal.addEntryPath(entryPath, { skipExportsAnalysis: true });
            }
            continue;
          }
          const specifierFilePath = handleInput(input, workspace, filePath);
          if (specifierFilePath) principal.addEntryPath(specifierFilePath, { skipExportsAnalysis: true });
        }
      }

      if (file.importGlobs.length > 0) {
        const [analyzedImportGlobs, entryImportGlobs] = partition(file.importGlobs, glob => glob.analyzeExports);
        const analyzed = resolveImportGlobs(analyzedImportGlobs, filePath, principal.resolveGlobPattern, workspace.dir);
        for (const importedFilePath of analyzed) principal.addProgramPath(importedFilePath);
        const entries = resolveImportGlobs(entryImportGlobs, filePath, principal.resolveGlobPattern, workspace.dir);
        for (const importedFilePath of entries) principal.addEntryPath(importedFilePath, { skipExportsAnalysis: true });
      }

      file.imports.unresolved = unresolvedImports;

      const pluginRefs = externalRefsFromInputs?.get(filePath);
      if (pluginRefs) for (const ref of pluginRefs) file.imports.externalRefs.add(ref);

      const node = graph.get(filePath);
      if (node) {
        node.skipExports = file.skipExports;
        node.imports = file.imports;
        node.exports = file.exports;
        node.duplicates = file.duplicates;
        node.scripts = file.scripts;
        node.importGlobs = file.importGlobs;
        updateImportMap(node, file.imports.internal, graph);
        if (keepForwardImports) node.internalImportCache = file.imports.internal;
      } else {
        updateImportMap(file, file.imports.internal, graph);
        if (keepForwardImports) file.internalImportCache = file.imports.internal;
        graph.set(filePath, file);
      }
    }
  };

  principal.init();

  subpathReferences.reset();

  streamer.cast('Analyzing source files');

  await principal.walkAndAnalyze(
    (filePath, parseResult, sourceText, cachedFile) => {
      analyzeSourceFile(filePath, sourceText, parseResult, cachedFile);
      const node = graph.get(filePath);
      if (!node) return;
      const paths: string[] = [];
      for (const importPath of node.imports.internal.keys()) {
        if (!isInNodeModules(importPath)) paths.push(importPath);
      }
      if (!keepForwardImports) {
        node.imports.internal.clear();
        node.imports.imports.clear();
      }
      return paths;
    },
    (specifier, filePath) => {
      subpathReferences.add(specifier, filePath);
      if (!options.isReportDependencies) return;
      const packageName = getPackageNameFromModuleSpecifier(specifier);
      if (!packageName || !isGitIgnored(filePath)) return;
      const workspace = chief.findWorkspaceByFilePath(filePath);
      if (workspace) deputy.maybeAddReferencedExternalDependency(workspace, packageName, { specifier });
    }
  );

  for (const filePath of principal.getUnreferencedFiles()) {
    if (IS_DTS.test(filePath)) {
      const loaded = principal.fileManager.loadSourceText(filePath);
      const sourceText = typeof loaded === 'string' ? loaded : await loaded;
      principal.fileManager.sourceTextCache.delete(filePath);
      if (isAmbientDeclarationFile(filePath, sourceText)) continue;
    }
    unreferencedFiles.add(filePath);
  }

  principal.reconcileCache();

  perfObserver.addMemoryMark('build');

  if (externalRefsFromInputs) {
    for (const [filePath, refs] of externalRefsFromInputs) {
      if (!graph.has(filePath)) graph.set(filePath, createFileNode());
      // oxlint-disable-next-line @typescript-eslint/no-non-null-assertion
      for (const ref of refs) graph.get(filePath)!.imports.externalRefs.add(ref);
    }
  }

  return {
    graph,
    configurationFiles,
    entryPaths: principal.entryPaths,
    analyzedFiles,
    unreferencedFiles,
    analyzeSourceFile: async (filePath: string) => {
      const loaded = principal.fileManager.loadSourceText(filePath);
      const sourceText = typeof loaded === 'string' ? loaded : await loaded;
      analyzeSourceFile(filePath, sourceText);
    },
    enabledPluginsStore,
  };
});
