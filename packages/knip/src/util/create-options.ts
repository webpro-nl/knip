import { ISSUE_TYPES, KNIP_CONFIG_LOCATIONS } from '../constants.ts';
import type { IssueType } from '../types/issues.ts';
import type { Options } from '../types/options.ts';
import type { PackageJson } from '../types/package-json.ts';
import { arrayify } from './array.ts';
import { getCatalogContainer } from './catalog.ts';
import { parseNumericOption, type ParsedCLIArgs } from './cli-arguments.ts';
import { ConfigurationError } from './errors.ts';
import { findFile, loadJSON, tryRealCwd } from './fs.ts';
import {
  getIncludedIssueTypes,
  shorthandCycles,
  shorthandDeps,
  shorthandExports,
  shorthandFiles,
} from './get-included-issue-types.ts';
import { defaultRules } from './issue-initializers.ts';
import { loadResolvedConfigFile } from './load-config.ts';
import { _load, unload } from './loader.ts';
import { logWarning } from './log.ts';
import { getKeysByValue } from './object.ts';
import { parseConfiguration } from './parse-configuration.ts';
import { timerify } from './Performance.ts';
import { isAbsolute, isInternal, isSameOrAncestor, join, relative, resolveCwd, toAbsolute } from './path.ts';
import { splitTags } from './tag.ts';

interface CreateOptions extends Partial<Options> {
  args?: ParsedCLIArgs;
}

/**
 * - Loads package.json/pnpm-workspace.yaml
 * - Loads & validates knip.json
 * - Creates options
 */
export const createOptions = timerify(async (options: CreateOptions, isReload = false) => {
  const { args = {} } = options;
  const directory = resolveCwd(options.cwd ?? args.directory ?? '.');
  const cwd = tryRealCwd(directory);
  const toReal = (filePath: string) => {
    if (cwd === directory || !isAbsolute(filePath)) return filePath;
    const absolutePath = resolveCwd(filePath);
    return isSameOrAncestor(directory, absolutePath) ? join(cwd, relative(directory, absolutePath)) : filePath;
  };
  const fixTypes = (options.fixTypes ?? args['fix-type'] ?? []).flatMap(type => type.split(','));
  const isFixFiles = args['allow-remove-files'] && (fixTypes.length === 0 || fixTypes.includes('files'));
  const isFix = args.fix ?? options.isFix ?? isFixFiles ?? fixTypes.length > 0;
  const isSuppressAll = args['suppress-all'] ?? false;
  const isPruneSuppressions = args['prune-suppressions'] ?? false;

  if (isFix && (isSuppressAll || isPruneSuppressions)) {
    const fixFlag = args.fix || options.isFix ? '--fix' : fixTypes.length ? '--fix-type' : '--allow-remove-files';
    const writeFlag = isSuppressAll ? '--suppress-all' : '--prune-suppressions';
    throw new ConfigurationError(
      `Cannot combine ${fixFlag} with ${writeFlag}. Run fixes first, then run Knip with ${writeFlag}.`
    );
  }

  const manifestPath = findFile(cwd, 'package.json');
  const manifest: PackageJson = manifestPath && (await loadJSON(manifestPath));

  if (!(manifestPath && manifest)) {
    throw new ConfigurationError('Unable to find package.json');
  }

  let configFilePath: string | undefined;
  for (const configPath of args.config ? [toReal(args.config)] : KNIP_CONFIG_LOCATIONS) {
    const resolvedConfigFilePath = isAbsolute(configPath) ? configPath : findFile(cwd, configPath);
    if (resolvedConfigFilePath) {
      configFilePath = resolvedConfigFilePath;
      break;
    }
  }

  if (args.config && !configFilePath && !manifest.knip) {
    throw new ConfigurationError(`Unable to find ${args.config} or package.json#knip`);
  }

  if (options.isSession && !isReload && configFilePath) unload([configFilePath]);

  const loadedConfig = Object.assign(
    {},
    manifest.knip,
    configFilePath ? await loadResolvedConfigFile(configFilePath, args) : {}
  );

  const validIssueTypes = new Set<string>(ISSUE_TYPES);
  for (const key of ['rules', 'include', 'exclude'] as const) {
    const value = loadedConfig[key];
    if (!value) continue;
    if (Array.isArray(value)) {
      const invalid = value.filter((v: string) => !validIssueTypes.has(v));
      if (invalid.length > 0) {
        loadedConfig[key] = value.filter((v: string) => validIssueTypes.has(v));
        for (const name of invalid) logWarning(`Ignored unknown issue type "${name}" in ${key}`);
      }
    } else if (typeof value === 'object') {
      for (const name in value) {
        if (!validIssueTypes.has(name)) {
          delete value[name];
          logWarning(`Ignored unknown issue type "${name}" in ${key}`);
        }
      }
    }
  }

  const parsedConfig = parseConfiguration(loadedConfig);

  if (!configFilePath && manifest.knip) configFilePath = manifestPath;

  const pnpmWorkspacePath = findFile(cwd, 'pnpm-workspace.yaml');
  const pnpmWorkspace = pnpmWorkspacePath && (await _load(pnpmWorkspacePath));

  const catalog = [await getCatalogContainer(cwd, manifest, manifestPath, pnpmWorkspacePath, pnpmWorkspace)];

  for (const source in pnpmWorkspace?.include) {
    if (!source.startsWith('.')) continue;
    const filePath = join(cwd, source);
    const included = await _load(filePath);
    if (!included) continue;
    catalog.push({ filePath, catalog: included.catalog, catalogs: included.catalogs, overrides: included.overrides });
  }

  const workspaces =
    pnpmWorkspace?.packages ??
    (manifest.workspaces
      ? Array.isArray(manifest.workspaces)
        ? manifest.workspaces
        : (manifest.workspaces.packages ?? [])
      : []);

  const isStrict = options.isStrict ?? args.strict ?? false;
  const isProduction = options.isProduction ?? args.production ?? isStrict;
  const suppressionsSuffix = isStrict ? '.strict' : isProduction ? '.production' : '';
  const isDebug = args.debug ?? false;
  const isTrace = Boolean(args.trace ?? args['trace-file'] ?? args['trace-export'] ?? args['trace-dependency']);

  const rules = { ...defaultRules, ...parsedConfig.rules };
  const excludesFromRules = getKeysByValue(rules, 'off');

  const includedIssueTypes = getIncludedIssueTypes({
    isProduction,
    exclude: [...excludesFromRules, ...(parsedConfig.exclude ?? [])],
    include: parsedConfig.include ?? [],
    excludeOverrides: options.excludedIssueTypes ?? args.exclude ?? [],
    includeOverrides: [
      ...(options.includedIssueTypes ?? args.include ?? []),
      ...(args.dependencies ? shorthandDeps : []),
      ...(args.exports ? shorthandExports : []),
      ...(args.files ? shorthandFiles : []),
      ...(args.cycles ? shorthandCycles : []),
    ],
  });

  for (const [key, value] of Object.entries(includedIssueTypes) as [IssueType, boolean][]) {
    if (!value) rules[key] = 'off';
  }

  const tags = splitTags(args.tags ?? options.tags ?? parsedConfig.tags ?? []);

  const workspace = options.workspace ?? args.workspace;

  const toPreprocessor = (specifier: string) => (isInternal(specifier) ? toAbsolute(specifier, cwd) : specifier);
  const configuredPreprocessor = arrayify(parsedConfig.preprocessor).map(toPreprocessor);
  const preprocessor = args.preprocessor ? args.preprocessor.map(toPreprocessor) : configuredPreprocessor;
  // A configured preprocessor stays referenced by the config file even when --preprocessor overrides which ones run
  const preprocessorInputs = args.preprocessor
    ? [...new Set([...configuredPreprocessor, ...preprocessor])]
    : preprocessor;
  const preprocessorOptions =
    args['preprocessor-options'] ??
    (parsedConfig.preprocessorOptions ? JSON.stringify(parsedConfig.preprocessorOptions) : '');

  return {
    createdFrom: options,
    cacheLocation: args['cache-location'] ?? join(cwd, 'node_modules', '.cache', 'knip'),
    catalog,
    config: args.config,
    configFilePath,
    cwd,
    cycles: args.cycles ?? false,
    dependencies: args.dependencies ?? false,
    exports: args.exports ?? false,
    files: args.files ?? false,
    fixTypes,
    gitignore: args['no-gitignore'] ? false : (options.gitignore ?? true),
    includedIssueTypes,
    isCache: args.cache ?? false,
    isDebug,
    isDisableConfigHints: args['no-config-hints'] || isProduction,
    isDisableTagHints: Boolean(args['no-tag-hints']),
    isFix,
    isFixCatalog: fixTypes.length === 0 || fixTypes.includes('catalog'),
    isFixDependencies: fixTypes.length === 0 || fixTypes.includes('dependencies'),
    isFixFiles,
    isFixUnusedExports: fixTypes.length === 0 || fixTypes.includes('exports'),
    isFixUnusedTypes: fixTypes.length === 0 || fixTypes.includes('types'),
    isFormat: args.format ?? options.isFormat ?? false,
    isIncludeEntryExports: args['include-entry-exports'] ?? options.isIncludeEntryExports ?? false,
    isIncludeSubpathExports: args['include-subpath-exports'] ?? options.isIncludeSubpathExports ?? false,
    isProduction,
    isReportDependencies:
      includedIssueTypes.dependencies ||
      includedIssueTypes.unlisted ||
      includedIssueTypes.unresolved ||
      includedIssueTypes.binaries,
    isReportExports:
      includedIssueTypes.exports ||
      includedIssueTypes.types ||
      includedIssueTypes.nsExports ||
      includedIssueTypes.nsTypes ||
      includedIssueTypes.enumMembers ||
      includedIssueTypes.namespaceMembers ||
      includedIssueTypes.classMembers ||
      includedIssueTypes.duplicates,
    isReportCycles: includedIssueTypes.cycles,
    isReportFiles: includedIssueTypes.files,
    isReportTypes:
      includedIssueTypes.types ||
      includedIssueTypes.nsTypes ||
      includedIssueTypes.enumMembers ||
      includedIssueTypes.namespaceMembers,
    isReportValues: includedIssueTypes.exports || includedIssueTypes.nsExports || includedIssueTypes.classMembers,
    isSession: options.isSession ?? args.watch ?? options.isWatch ?? false,
    isShowProgress:
      !isDebug &&
      !isTrace &&
      args['no-progress'] !== true &&
      options.isShowProgress !== false &&
      process.stdout.isTTY &&
      typeof process.stdout.cursorTo === 'function',

    isStrict,
    isPruneSuppressions,
    isSuppressAll,
    isTrace,
    isTreatConfigHintsAsErrors: args['treat-config-hints-as-errors'] ?? parsedConfig.treatConfigHintsAsErrors ?? false,
    isTreatTagHintsAsErrors: args['treat-tag-hints-as-errors'] ?? parsedConfig.treatTagHintsAsErrors ?? false,
    isUseTscFiles: options.isUseTscFiles ?? args['use-tsconfig-files'] ?? (options.isSession && !configFilePath),
    isWatch: args.watch ?? options.isWatch ?? false,
    maxIssues: parseNumericOption(args['max-issues'], 'max-issues') ?? 0,
    maxShowIssues: parseNumericOption(args['max-show-issues'], 'max-show-issues'),
    parsedConfig,
    preprocessor,
    preprocessorInputs,
    preprocessorOptions,
    checkSuppressions: args['check-suppressions'] ?? false,
    noSuppressions: options.noSuppressions ?? args['no-suppressions'] ?? false,
    rules,
    tags,
    suppressionsLocation: args['suppressions-location'] ?? `.knip-suppressions${suppressionsSuffix}.json`,
    traceDependency: args['trace-dependency'],
    traceExport: args['trace-export'],
    traceFile: args['trace-file'] ? toAbsolute(toReal(args['trace-file']), cwd) : undefined,
    tsConfigFile: args.tsConfig,
    workspace,
    workspaces,
  };
}, 'createOptions');

export type MainOptions = Awaited<ReturnType<typeof createOptions>>;
