import picomatch from 'picomatch';
import { isDynamicPattern } from 'globster';
import { _getInputsFromScripts } from './binaries/index.ts';
import { getScriptCommands } from './binaries/plugins.ts';
import { CacheConsultant } from './CacheConsultant.ts';
import { isDefaultPattern, type Workspace } from './ConfigurationChief.ts';
import { DEFAULT_EXTENSIONS, ROOT_WORKSPACE_NAME } from './constants.ts';
import { getFilteredScripts } from './manifest/helpers.ts';
import { PluginEntries, Plugins } from './plugins.ts';
import type {
  EnsuredPluginConfiguration,
  GetInputsFromScriptsPartial,
  HandleInput,
  Plugin,
  PluginCommand,
  RegisterCompiler,
  RegisterVisitorsOptions,
  SourceMap,
  WorkspaceConfiguration,
} from './types/config.ts';
import type { ConfigurationHint } from './types/issues.ts';
import type { PluginName } from './types/PluginNames.ts';
import type { PackageJson } from './types/package-json.ts';
import type { DependencySet } from './types/workspace.ts';
import { createManifest, type Manifest } from './util/package-json.ts';
import { isExternalReExportsOnly } from './typescript/ast-helpers.ts';
import { _parseFile } from './typescript/ast-nodes.ts';
import { compact } from './util/array.ts';
import type { MainOptions } from './util/create-options.ts';
import { debugLog, debugLogArray, debugLogObject } from './util/debug.ts';
import { _glob, hasNoProductionSuffix, hasProductionSuffix, negate } from './util/glob.ts';
import { type ConfigInput, type Input, isConfig, isEntry, toDebugString, toEntry } from './util/input.ts';
import { filterTransitiveDependencies } from './util/filter-transitive-dependencies.ts';
import { timerify } from './util/Performance.ts';
import { basename, dirname, extname, join, relative, toAbsolute, toRelative } from './util/path.ts';
import { extractPatternExtensions } from './util/pattern-extensions.ts';
import { formatCauseMessage } from './util/errors.ts';
import { logError } from './util/log.ts';
import { loadConfigForPlugin } from './util/plugin.ts';
import { hasUnhandledRejection, trackConfigLoad } from './util/unhandled-rejection.ts';
import type { ConfigurationFiles } from './session/configuration.ts';

type WorkspaceManagerOptions = {
  name: string;
  dir: string;
  configKey?: string;
  config: WorkspaceConfiguration;
  manifest: PackageJson;
  dependencies: DependencySet;
  allDependencies: DependencySet;
  rootManifest: Manifest | undefined;
  handleInput: HandleInput;
  handleConfigLoadError: () => void;
  findWorkspaceByFilePath: (filePath: string) => Workspace | undefined;
  getManifest: (dir: string) => Manifest | undefined;
  readRawFile: (filePath: string) => string;
  negatedWorkspacePatterns: string[];
  ignoredWorkspacePatterns: string[];
  enabledPluginsInAncestors: string[];
  configFilesMap: Map<string, Map<PluginName, Set<string>>>;
  configArgsMap?: Map<string, Partial<Record<PluginName, PluginCommand[]>>>;
  hasPrecollectedManifestConfigArgs?: boolean;
  processedWorkspaces?: Set<string>;
  configurationFiles?: ConfigurationFiles;
  options: MainOptions;
};

type CacheItem = {
  resolveConfig?: Input[];
  resolveFromAST?: Input[];
  configFile?: Input;
  configArgsKey?: string;
  configArgs?: Partial<Record<PluginName, PluginCommand[]>>;
};

const nullConfig: EnsuredPluginConfiguration = { config: null, entry: null, project: null };

const hasNonManifestConfig = (paths: Iterable<string>) => {
  for (const path of paths) if (basename(path) !== 'package.json') return true;
  return false;
};

export const getConfigArgTargetWorkspaces = (
  plugin: PluginName,
  command: PluginCommand,
  sourceWorkspaceName: string,
  findWorkspaceByFilePath: (filePath: string) => Workspace | undefined
): string[] => {
  const targetDir =
    plugin === 'wrangler' && typeof command.args.cwd === 'string' && command.args.cwd && !command.args.cwd.includes('$')
      ? toAbsolute(command.args.cwd, command.cwd)
      : command.cwd;
  const targets = new Set<string>([sourceWorkspaceName]);
  const cwdWs = findWorkspaceByFilePath(join(targetDir, 'package.json'));
  if (cwdWs) targets.add(cwdWs.name);
  if (command.args.config !== undefined) {
    for (const cfg of [command.args.config].flat()) {
      if (typeof cfg === 'string' && cfg && !cfg.includes('$')) {
        const cfgWs = findWorkspaceByFilePath(toAbsolute(cfg, targetDir));
        if (cfgWs) targets.add(cfgWs.name);
      }
    }
  }
  return Array.from(targets);
};

/**
 * - Determines enabled plugins
 * - Hands out workspace and plugin glob patterns
 * - Calls enabled plugins to find referenced dependencies
 */
export class WorkspaceWorker {
  name: string;
  dir: string;
  configKey: string | undefined;
  config: WorkspaceConfiguration;
  manifest: Manifest;
  rootManifest: Manifest | undefined;
  dependencies: DependencySet;
  allDependencies: DependencySet;
  handleInput: HandleInput;
  handleConfigLoadError: () => void;
  findWorkspaceByFilePath: (filePath: string) => Workspace | undefined;
  getManifest: (dir: string) => Manifest | undefined;
  readRawFile: (filePath: string) => string;
  negatedWorkspacePatterns: string[] = [];
  ignoredWorkspacePatterns: string[] = [];

  options: MainOptions;

  enabledPluginsMap: Partial<Record<PluginName, boolean>> = {};
  enabledPlugins: PluginName[] = [];
  enabledPluginsInAncestors: string[];

  cache: CacheConsultant<Partial<Record<PluginName, CacheItem>>>;

  configFilesMap: Map<string, Map<PluginName, Set<string>>>;
  configArgsMap: Map<string, Partial<Record<PluginName, PluginCommand[]>>>;
  hasPrecollectedManifestConfigArgs: boolean;
  processedWorkspaces: Set<string>;
  configurationFiles: ConfigurationFiles | undefined;

  constructor({
    name,
    dir,
    configKey,
    config,
    manifest,
    dependencies,
    allDependencies,
    rootManifest,
    negatedWorkspacePatterns,
    ignoredWorkspacePatterns,
    enabledPluginsInAncestors,
    handleInput,
    handleConfigLoadError,
    findWorkspaceByFilePath,
    getManifest,
    readRawFile,
    configFilesMap,
    configArgsMap = new Map(),
    hasPrecollectedManifestConfigArgs = false,
    processedWorkspaces = new Set(),
    configurationFiles,
    options,
  }: WorkspaceManagerOptions) {
    this.name = name;
    this.dir = dir;
    this.configKey = configKey;
    this.config = config;
    this.manifest = createManifest(manifest);
    this.rootManifest = rootManifest;
    this.dependencies = dependencies;
    this.allDependencies = allDependencies;
    this.negatedWorkspacePatterns = negatedWorkspacePatterns;
    this.ignoredWorkspacePatterns = ignoredWorkspacePatterns;
    this.enabledPluginsInAncestors = enabledPluginsInAncestors;
    this.configFilesMap = configFilesMap;
    this.configArgsMap = configArgsMap;
    this.hasPrecollectedManifestConfigArgs = hasPrecollectedManifestConfigArgs;
    this.processedWorkspaces = processedWorkspaces;
    this.configurationFiles = configurationFiles;

    this.handleInput = handleInput;
    this.handleConfigLoadError = handleConfigLoadError;
    this.findWorkspaceByFilePath = findWorkspaceByFilePath;
    this.getManifest = getManifest;
    this.readRawFile = readRawFile;

    this.options = options;

    this.cache = new CacheConsultant(`plugins-${name}`, options);

    this.getConfigurationHints = timerify(this.getConfigurationHints.bind(this), 'getConfigurationHints');
  }

  public async init() {
    this.enabledPlugins = await this.determineEnabledPlugins();
  }

  private async determineEnabledPlugins() {
    const manifest = this.manifest;
    const enabledPlugins: PluginName[] = [];

    for (const [pluginName, plugin] of PluginEntries) {
      if (this.config[pluginName] === false) continue;
      if (this.options.cwd !== this.dir && plugin.isRootOnly) continue;
      if (this.config[pluginName]) {
        this.enabledPluginsMap[pluginName] = true;
        enabledPlugins.push(pluginName);
        continue;
      }
      const isEnabledInAncestor = this.enabledPluginsInAncestors.includes(pluginName);
      if (
        isEnabledInAncestor ||
        (typeof plugin.isEnabled === 'function' &&
          (await plugin.isEnabled({
            cwd: this.dir,
            rootCwd: this.options.cwd,
            manifest,
            dependencies: this.dependencies,
            config: this.config,
            getScriptCommands,
          })))
      ) {
        this.enabledPluginsMap[pluginName] = true;
        enabledPlugins.push(pluginName);
      }
    }

    return enabledPlugins;
  }

  private getConfigForPlugin(pluginName: PluginName): EnsuredPluginConfiguration {
    const config = this.config[pluginName];
    return typeof config === 'undefined' || typeof config === 'boolean' ? nullConfig : config;
  }

  getEntryFilePatterns() {
    const { entry } = this.config;
    if (entry.length === 0) return [];
    const excludeProductionNegations = entry.filter(pattern => !(pattern.startsWith('!') && pattern.endsWith('!')));
    return [excludeProductionNegations, this.negatedWorkspacePatterns].flat();
  }

  getProjectFilePatterns(projectFilePatterns: string[]) {
    const { project } = this.config;
    if (project.length === 0) return [];
    const excludeProductionNegations = project.filter(pattern => !(pattern.startsWith('!') && pattern.endsWith('!')));
    return [excludeProductionNegations, projectFilePatterns, this.negatedWorkspacePatterns].flat();
  }

  getPluginProjectFilePatterns(patterns: string[] = []) {
    for (const [pluginName, plugin] of PluginEntries) {
      const pluginConfig = this.getConfigForPlugin(pluginName);
      if (this.enabledPluginsMap[pluginName]) {
        const { entry, project } = pluginConfig;
        patterns.push(...(project ?? entry ?? plugin.project ?? []));
      }
    }
    return [patterns, this.negatedWorkspacePatterns].flat();
  }

  private getPluginConfig(plugin: Plugin) {
    return typeof plugin.config === 'function' ? plugin.config({ cwd: this.dir }) : plugin.config;
  }

  getPluginConfigPatterns() {
    const patterns: string[] = [];
    for (const [pluginName, plugin] of PluginEntries) {
      const pluginConfig = this.getConfigForPlugin(pluginName);
      if (this.enabledPluginsMap[pluginName] && pluginConfig) {
        patterns.push(...(pluginConfig.config ?? this.getPluginConfig(plugin) ?? []));
      }
    }
    return patterns;
  }

  getPluginEntryFilePatterns(patterns: string[], base?: string) {
    const negateWorkspaces = patterns.some(pattern => pattern.startsWith('**/')) ? this.negatedWorkspacePatterns : [];
    const prefix = `${this.name}/`;
    const toWorkspaceRelative = (name: string) => (name.startsWith(prefix) ? name.slice(prefix.length) : name);
    const ignoredWorkspaces = base
      ? this.ignoredWorkspacePatterns.map(toWorkspaceRelative)
      : this.ignoredWorkspacePatterns;
    return [patterns, negateWorkspaces, ignoredWorkspaces.map(negate)].flat();
  }

  private getNegatedDevelopmentEntryFiles() {
    const { entry } = this.config;
    return entry.filter(pattern => hasNoProductionSuffix(pattern) && !entry.includes(`${pattern}!`)).map(negate);
  }

  getProductionEntryFilePatterns() {
    const entry = this.config.entry.filter(hasProductionSuffix);
    if (entry.length === 0) return [];
    const negatedEntryFiles = this.getNegatedDevelopmentEntryFiles();
    return [entry, negatedEntryFiles, this.negatedWorkspacePatterns].flat();
  }

  getProductionProjectFilePatterns() {
    const project = this.config.project;
    if (project.length === 0) return this.getProductionEntryFilePatterns();
    // A plain pattern that is also listed as `pattern!` is dropped, as `pattern!` applies in default mode too
    const _project = project.flatMap(pattern => {
      if (pattern.endsWith('!') || pattern.startsWith('!')) return [pattern];
      return project.includes(`${pattern}!`) ? [] : [negate(pattern)];
    });
    const negatedEntryFiles = this.getNegatedDevelopmentEntryFiles();
    const negatedPluginConfigPatterns = this.getPluginConfigPatterns().map(negate);
    const negatedPluginProjectFilePatterns = this.getPluginProjectFilePatterns().map(negate);

    return [
      _project,
      negatedEntryFiles,
      negatedPluginConfigPatterns,
      negatedPluginProjectFilePatterns,
      this.negatedWorkspacePatterns,
    ].flat();
  }

  private getConfigurationFilePatterns(pluginName: PluginName) {
    const plugin = Plugins[pluginName];
    const pluginConfig = this.getConfigForPlugin(pluginName);
    return pluginConfig.config ?? this.getPluginConfig(plugin) ?? [];
  }

  public async registerCompilers(registerCompiler: RegisterCompiler) {
    const cwd = this.dir;
    const hasDependency = (packageName: string) => this.dependencies.has(packageName);
    for (const [pluginName, plugin] of PluginEntries) {
      if (!plugin.registerCompilers) continue;
      if (this.config[pluginName] === false) continue;
      if (this.options.cwd !== this.dir && plugin.isRootOnly) continue;
      await plugin.registerCompilers({ cwd, dependencies: this.allDependencies, hasDependency, registerCompiler });
    }
  }

  public async resolveSourceMaps() {
    const options = {
      cwd: this.dir,
      rootCwd: this.options.cwd,
      manifest: this.manifest,
      rootManifest: this.rootManifest,
      dependencies: this.dependencies,
    };
    const pairs: SourceMap[] = [];
    for (const pluginName of this.enabledPlugins) {
      const plugin = Plugins[pluginName];
      if (!plugin.resolveSourceMap) continue;
      for (const pair of await plugin.resolveSourceMap(options)) pairs.push(pair);
    }
    return pairs;
  }

  public registerVisitors(options: RegisterVisitorsOptions) {
    for (const pluginName of this.enabledPlugins) {
      if (options.registeredPlugins.has(pluginName)) continue;
      const plugin = Plugins[pluginName];
      if (plugin.registerVisitors) {
        options.registeredPlugins.add(pluginName);
        plugin.registerVisitors(options);
      }
    }
  }

  public async runPlugins() {
    const wsName = this.name;
    const cwd = this.dir;
    const rootCwd = this.options.cwd;
    const manifest = this.manifest;
    const containingFilePath = join(cwd, 'package.json');
    const isProduction = this.options.isProduction;

    const rootManifest = this.rootManifest;
    const getManifest = this.getManifest;
    const baseOptions = { manifest, rootManifest, cwd, rootCwd, containingFilePath, getManifest };

    // Get dependencies from package.json#scripts
    const baseScriptOptions = { ...baseOptions, isProduction, enabledPlugins: this.enabledPlugins, getScriptCommands };
    const [productionScripts, developmentScripts] = getFilteredScripts(manifest.scripts ?? {});
    const configArgsByPlugin: Partial<Record<PluginName, PluginCommand[]>> = {};
    const routedConfigArgs = this.configArgsMap.get(wsName);
    if (routedConfigArgs) {
      for (const [name, commands] of Object.entries(routedConfigArgs)) {
        if (!commands) continue;
        const plugin = name as PluginName;
        (configArgsByPlugin[plugin] ??= []).push(...commands);
      }
      this.configArgsMap.delete(wsName);
    }

    const routeConfigArgs = (source?: Partial<Record<PluginName, PluginCommand[]>>) => {
      if (!source) return;
      for (const [name, commands] of Object.entries(source)) {
        if (!commands) continue;
        const plugin = name as PluginName;
        for (const command of commands) {
          let addedLocally = false;
          for (const targetName of getConfigArgTargetWorkspaces(
            plugin,
            command,
            wsName,
            this.findWorkspaceByFilePath
          )) {
            if (targetName !== wsName && !this.processedWorkspaces.has(targetName)) {
              let targetMap = this.configArgsMap.get(targetName);
              if (!targetMap) {
                targetMap = {};
                this.configArgsMap.set(targetName, targetMap);
              }
              (targetMap[plugin] ??= []).push(command);
            } else if (!addedLocally) {
              addedLocally = true;
              (configArgsByPlugin[plugin] ??= []).push(command);
            }
          }
        }
      }
    };

    const manifestConfigArgs: Partial<Record<PluginName, PluginCommand[]>> = {};
    const manifestScriptOptions = this.hasPrecollectedManifestConfigArgs
      ? baseOptions
      : { ...baseOptions, configArgsByPlugin: manifestConfigArgs };
    const inputsFromManifest = _getInputsFromScripts(Object.values(developmentScripts), manifestScriptOptions);
    const productionInputsFromManifest = _getInputsFromScripts(Object.values(productionScripts), manifestScriptOptions);
    for (const input of productionInputsFromManifest) input.production = true;
    if (!this.hasPrecollectedManifestConfigArgs) routeConfigArgs(manifestConfigArgs);

    // In production mode a development script that runs a single file names that file: it is resolved, not matched as
    // a pattern, so it never removes a production entry
    const toScriptInput = (input: Input): Input =>
      isProduction && isEntry(input) && !isDynamicPattern(input.specifier)
        ? { ...input, type: 'deferResolveEntry' }
        : input;

    const createGetInputsFromScripts =
      (
        containingFilePath: string,
        collectedConfigArgs?: Partial<Record<PluginName, PluginCommand[]>>
      ): GetInputsFromScriptsPartial =>
      (scripts, options) =>
        _getInputsFromScripts(scripts, {
          ...baseOptions,
          ...options,
          containingFilePath,
          configArgsByPlugin: collectedConfigArgs ?? configArgsByPlugin,
        }).map(toScriptInput);

    const inputs: Input[] = [];

    const configFilesMap = this.configFilesMap;
    const seen = new Map<PluginName, Set<string>>();
    const parsedConfigCache = new Map<string, ReturnType<typeof _parseFile> | undefined>();

    const getSeenConfigFiles = (pluginName: PluginName) => {
      let configFilePaths = seen.get(pluginName);
      if (!configFilePaths) {
        configFilePaths = new Set();
        seen.set(pluginName, configFilePaths);
      }
      return configFilePaths;
    };

    const storeConfigFilePath = (pluginName: PluginName, input: ConfigInput) => {
      const configFilePath = this.handleInput(input);
      if (configFilePath) {
        const workspace = this.findWorkspaceByFilePath(configFilePath);
        if (workspace) {
          // TODO Are we handling root → child and vice-versa transfers properly?
          const name = this.name === ROOT_WORKSPACE_NAME ? workspace.name : this.name;
          if (name === wsName && seen.get(pluginName)?.has(configFilePath)) return;

          let configFiles = configFilesMap.get(name);
          if (!configFiles) {
            configFiles = new Map();
            configFilesMap.set(name, configFiles);
          }
          let configFilePaths = configFiles.get(pluginName);
          if (!configFilePaths) {
            configFilePaths = new Set();
            configFiles.set(pluginName, configFilePaths);
          }
          configFilePaths.add(configFilePath);
        }
      }
    };

    for (const input of [...inputsFromManifest, ...productionInputsFromManifest]) {
      const inputContainingFilePath = input.containingFilePath ?? containingFilePath;
      if (isConfig(input)) {
        storeConfigFilePath(input.pluginName, { ...input, containingFilePath: inputContainingFilePath });
      } else {
        inputs.push({ ...toScriptInput(input), containingFilePath: inputContainingFilePath });
      }
    }

    const runPlugin = async (pluginName: PluginName, patterns: string[], isResolvedConfigFiles = false) => {
      const plugin = Plugins[pluginName];
      const config = this.getConfigForPlugin(pluginName);

      if (!config) return [];

      const inputs: Input[] = [];
      const seenConfigFiles = getSeenConfigFiles(pluginName);
      const addInput = (input: Input, containingFilePath = input.containingFilePath) => {
        if (isConfig(input)) {
          storeConfigFilePath(input.pluginName, { ...input, containingFilePath });
        } else {
          inputs.push(Object.assign(input, { containingFilePath }));
        }
      };

      const label = 'config file';
      const configFilePaths = _glob({ patterns, cwd: rootCwd, dir: cwd, gitignore: false, label });
      if (isResolvedConfigFiles) {
        for (const filePath of patterns) {
          if (!configFilePaths.has(filePath)) seenConfigFiles.add(filePath);
        }
      }

      const options = {
        ...baseScriptOptions,
        pluginName,
        config,
        configArgs: configArgsByPlugin[pluginName],
        configFilePath: containingFilePath,
        configFileDir: cwd,
        configFileName: '',
        isResolvedConfigFile: isResolvedConfigFiles,
        getInputsFromScripts: createGetInputsFromScripts(containingFilePath),
      };

      if (config.entry) {
        const entryOptions = isProduction && plugin.production?.length ? { production: true } : undefined;
        for (const id of config.entry) inputs.push(toEntry(id, entryOptions));
      } else if (
        (!plugin.resolveConfig && !plugin.resolveFromAST) ||
        (!hasNonManifestConfig(configFilePaths) &&
          (!this.configFilesMap.get(wsName)?.get(pluginName) ||
            this.configFilesMap.get(wsName)?.get(pluginName)?.size === 0))
      ) {
        if (plugin.entry) for (const id of plugin.entry) inputs.push(toEntry(id));
        if (plugin.production) for (const id of plugin.production) inputs.push(toEntry(id, { production: true }));
      }

      if (typeof plugin.setup === 'function') await plugin.setup();

      const rawConfigArgsKey =
        this.options.isCache && configArgsByPlugin[pluginName]
          ? JSON.stringify(configArgsByPlugin[pluginName])
          : undefined;
      const configArgsKey = rawConfigArgsKey
        ? `${rawConfigArgsKey}\0${Array.from(configFilePaths).sort().join('\0')}`
        : undefined;
      for (const configFilePath of configFilePaths) {
        if (seenConfigFiles.has(configFilePath)) continue;
        seenConfigFiles.add(configFilePath);
        this.configurationFiles?.paths.add(configFilePath);

        const isManifest = basename(configFilePath) === 'package.json';
        const fd = isManifest ? undefined : this.cache.getFileDescriptor(configFilePath);

        const data = fd?.changed ? undefined : fd?.meta?.data?.[pluginName];
        if (data && data.configArgsKey === configArgsKey) {
          if (data.resolveConfig) for (const id of data.resolveConfig) addInput(id, configFilePath);
          if (data.resolveFromAST) for (const id of data.resolveFromAST) addInput(id, configFilePath);
          if (data.configFile) addInput(data.configFile);
          routeConfigArgs(data.configArgs);
          continue;
        }

        let parsed: ReturnType<typeof _parseFile> | undefined;
        if (!isManifest && (!plugin.parseConfig || plugin.resolveFromAST)) {
          if (parsedConfigCache.has(configFilePath)) {
            parsed = parsedConfigCache.get(configFilePath);
          } else {
            const sourceText = this.readRawFile(configFilePath);
            parsed = sourceText ? _parseFile(configFilePath, sourceText) : undefined;
            parsedConfigCache.set(configFilePath, parsed);
          }
        }

        const localConfigArgs: Partial<Record<PluginName, PluginCommand[]>> = {};
        const resolveOpts = {
          ...options,
          getInputsFromScripts: createGetInputsFromScripts(configFilePath, localConfigArgs),
          configFilePath,
          configFileDir: dirname(configFilePath),
          configFileName: basename(configFilePath),
        };

        const cache: CacheItem = { configArgsKey };
        let hasLoadConfigError = false;
        let isLoadConfig = true;

        if (plugin.resolveFromAST && parsed) {
          const result = plugin.resolveFromAST(parsed.program, { ...resolveOpts, readFile: this.readRawFile });
          if (Array.isArray(result)) cache.resolveFromAST = result;
          else if (DEFAULT_EXTENSIONS.has(extname(configFilePath)) && parsed.errors.length === 0) {
            cache.resolveFromAST = result.inputs;
            isLoadConfig = result.isLoadConfig !== false;
          }
        }

        if (plugin.resolveConfig && isLoadConfig) {
          if (!plugin.parseConfig && parsed && isExternalReExportsOnly(parsed)) {
            cache.resolveConfig = [];
          }

          if (!cache.resolveConfig) {
            const isLoad =
              typeof plugin.isLoadConfig === 'function' ? plugin.isLoadConfig(resolveOpts, this.dependencies) : true;
            if (isLoad) {
              const resolveConfig = plugin.resolveConfig;
              try {
                const inputs = await trackConfigLoad(configFilePath, this.cache, async () => {
                  const localConfig = await loadConfigForPlugin(configFilePath, plugin, resolveOpts, pluginName);
                  return localConfig ? await resolveConfig(localConfig, resolveOpts) : undefined;
                });
                if (inputs) {
                  if (plugin.isFilterTransitiveDependencies && !isManifest) {
                    filterTransitiveDependencies(inputs, configFilePath, this.readRawFile);
                  }
                  for (const input of inputs) addInput(input, configFilePath);
                  cache.resolveConfig = inputs;
                }
              } catch (error) {
                hasLoadConfigError = true;
                const relPath = toRelative(configFilePath, this.options.cwd);
                const cause = formatCauseMessage(
                  error instanceof Error ? error : new Error(String(error)),
                  this.options.cwd
                );
                if (plugin.isLoadConfigOptional) {
                  debugLog(wsName, `Error loading ${relPath} (${cause})`);
                } else {
                  this.handleConfigLoadError();
                  logError(`Error loading ${relPath} (${cause})`);
                  logError('Please fix or visit https://knip.dev/reference/known-issues');
                }
              }
            }
          }
        }

        if (Object.keys(localConfigArgs).length > 0) {
          routeConfigArgs(localConfigArgs);
          cache.configArgs = localConfigArgs;
        }

        if (cache.resolveFromAST) for (const input of cache.resolveFromAST) addInput(input, configFilePath);

        if (!isManifest) {
          if (extname(configFilePath)) {
            inputs.push(toEntry(configFilePath));
            cache.configFile = toEntry(configFilePath);
          }

          if (hasLoadConfigError || hasUnhandledRejection()) {
            this.cache.removeEntry(configFilePath);
          } else if (fd?.meta) {
            this.cache.setFileData(configFilePath, { ...fd.meta.data, [pluginName]: cache });
          }
        }
      }

      if (plugin.resolve) {
        const dependencies = (await plugin.resolve(options)) ?? [];
        for (const id of dependencies) addInput(id, id.containingFilePath ?? containingFilePath);
      }

      // Any negated pattern will move all plugin inputs to new group, except config files (a plugin may exclude its own)
      if (inputs.some(input => input.specifier.startsWith('!'))) {
        for (const input of inputs) if (!seenConfigFiles.has(input.specifier)) input.group = pluginName;
      }

      return inputs;
    };

    const enabledPluginTitles = this.enabledPlugins.map(name => Plugins[name].title);
    debugLogObject(this.name, 'Enabled plugins', enabledPluginTitles);

    for (const pluginName of this.enabledPlugins) {
      const configFiles = this.configFilesMap.get(wsName);
      const patterns = [...this.getConfigurationFilePatterns(pluginName), ...(configFiles?.get(pluginName) ?? [])];
      this.configurationFiles?.addPatterns(this.dir, compact(patterns));
      configFiles?.delete(pluginName);
      for (const input of await runPlugin(pluginName, compact(patterns))) inputs.push(input);
    }

    {
      // Handle config files added from root or current workspace recursively
      const configFiles = this.configFilesMap.get(wsName);
      if (configFiles) {
        while (configFiles.size > 0) {
          const entry: [PluginName, Set<string>] | undefined = configFiles.entries().next().value;
          if (!entry) break;

          const [pluginName, dependencies] = entry;
          configFiles.delete(pluginName);

          // Referenced config files are handled by their own plugin, unless it's explicitly disabled
          if (this.config[pluginName] === false) {
            for (const id of dependencies) inputs.push(toEntry(id));
            continue;
          }

          const seenConfigFiles = getSeenConfigFiles(pluginName);
          const unprocessed: string[] = [];
          for (const filePath of dependencies) {
            if (!seenConfigFiles.has(filePath)) unprocessed.push(filePath);
          }
          if (unprocessed.length > 0) {
            for (const input of await runPlugin(pluginName, unprocessed, true)) inputs.push(input);
          }
        }
      }
    }

    debugLogArray(wsName, 'Plugin dependencies', () => compact(inputs.map(input => toDebugString(input, rootCwd))));

    return inputs;
  }

  public getConfigurationHints(
    type: 'entry' | 'project',
    patterns: string[],
    filePaths: ReadonlySet<string>,
    includedPaths: Set<string>,
    compilerExtensions?: Set<string>
  ) {
    const hints: ConfigurationHint[] = [];
    const entries = this.config[type].filter(pattern => !pattern.startsWith('!'));
    const workspaceName = this.name;
    const configKey = this.configKey;
    const hint = (type: ConfigurationHint['type'], identifier: string): ConfigurationHint =>
      configKey ? { type, identifier, workspaceName, configKey } : { type, identifier, workspaceName };
    const userDefinedPatterns = entries.filter(id => !isDefaultPattern(type, id));

    if (userDefinedPatterns.length === 0) return hints;

    if (filePaths.size === 0) {
      for (const pattern of userDefinedPatterns) {
        hints.push(hint(`${type}-empty`, pattern.replace(/!$/, '')));
      }
      return hints;
    }

    // Match relative paths (the workspace dir may contain glob characters), relativized up to the first match
    const dir = this.dir;
    const relativePaths: string[] = [];
    const hasMatch = (isMatch: (path: string) => boolean) => {
      let i = 0;
      for (const path of filePaths) {
        if (isMatch((relativePaths[i] ??= relative(dir, path)))) return true;
        i++;
      }
      return false;
    };

    for (const pattern of patterns) {
      if (pattern.startsWith('!')) continue;
      const id = pattern.replace(/!$/, '');
      if ((hasNoProductionSuffix(pattern) && patterns.includes(`${pattern}!`)) || includedPaths.has(join(dir, id))) {
        hints.push(hint(`${type}-redundant`, pattern));
      } else if (!hasMatch(picomatch(id))) {
        hints.push(hint(`${type}-empty`, pattern));
      }
    }

    if (type === 'project' && compilerExtensions) {
      const seen = new Set<string>();
      const patternExtensions = new Set<string>();
      for (const pattern of userDefinedPatterns) {
        for (const ext of extractPatternExtensions(pattern)) {
          patternExtensions.add(ext);
          if (seen.has(ext) || DEFAULT_EXTENSIONS.has(ext) || compilerExtensions.has(ext)) continue;
          seen.add(ext);
          hints.push(hint('project-extension-unregistered', ext));
        }
      }
      if (patternExtensions.size > 0) {
        for (const ext of compilerExtensions) {
          if (patternExtensions.has(ext)) continue;
          hints.push(hint('project-extension-excluded', ext));
        }
      }
    }

    return hints;
  }

  public onDispose() {
    this.cache.reconcile();
  }
}
