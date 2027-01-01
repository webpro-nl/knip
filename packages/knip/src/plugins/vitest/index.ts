import type { ParsedArgs } from '../../util/parse-args.ts';
import { DEFAULT_EXTENSIONS } from '../../constants.ts';
import type { Args } from '../../types/args.ts';
import type { Plugin, PluginOptions, Resolve, ResolveConfig } from '../../types/config.ts';
import { arrayify } from '../../util/array.ts';
import { filterTransitiveDependencies } from '../../util/filter-transitive-dependencies.ts';
import { findFileWithExtensions } from '../../util/fs.ts';
import { _dirGlob, _glob } from '../../util/glob.ts';
import { type Input, toBinary, toConfig, toModule, toEntryPath, toDependency, toEntry } from '../../util/input.ts';
import { extractBinary, getPackageNameFromModuleSpecifier, isInNodeModulesBin } from '../../util/modules.ts';
import { basename, isAbsolute, isInternal, isSameOrAncestor, join, toAbsolute, toPosix } from '../../util/path.ts';
import { createMockVisitor } from '../_test-runner/mock-visitor.ts';
import { resolveExtendedConfig } from '../oxlint/index.ts';
import { getPackInputs, getTaskInputs } from '../vite-plus/index.ts';
import { getConfigEnvs } from '../vite/config-env.ts';
import { getIndexHtmlInputs, toRootAlias } from '../vite/helpers.ts';
import { getAliasInputs, getExternalReporters, getScssAdditionalDataInputs, toEnvDependency } from './helpers.ts';
import { createImportActualVisitor } from './visitors/import-actual.ts';
import type {
  AliasOptions,
  ConfigEnv,
  ViteConfig,
  ViteConfigOrFn,
  VitestProject,
  VitestProjectConfig,
  VitestWorkspaceConfig,
} from './types.ts';

// https://vitest.dev/config/

const title = 'Vitest';

const enablers = ['vitest', 'vite-plus'];

const configExtensions = ['.ts', '.mts', '.cts', '.js', '.mjs', '.cjs'];

const projectConfigFile = /^vite(?:st)?(?:\.[\w-]+)?\.config\./;

const config = ['vitest.config.{js,mjs,ts,cjs,mts,cts}', 'vitest.{workspace,projects}.{js,mjs,ts,cjs,mts,cts,json}'];

const findConfigFile = (dir: string) =>
  findFileWithExtensions(join(dir, 'vitest.config'), configExtensions) ??
  findFileWithExtensions(join(dir, 'vite.config'), configExtensions);

const mocks = ['**/__mocks__/**/*.?(c|m)[jt]s?(x)'];

const testEntry = ['**/*.{bench,benchmark,test,test-d,spec,spec-d}.?(c|m)[jt]s?(x)'];

const entry = [...testEntry, ...mocks];

const benchmark = ['**/*.{bench,benchmark}.?(c|m)[jt]s?(x)'];

const typecheck = ['**/*.{test,spec}-d.?(c|m)[jt]s?(x)'];

const builtInCoverageProviders = new Set(['v8', 'istanbul', 'c8']);

const getCoverageInputs = (provider: string, customProviderModule: string | undefined, dir: string): Input[] =>
  builtInCoverageProviders.has(provider)
    ? [toDependency(`@vitest/coverage-${provider}`)]
    : customProviderModule
      ? [toModule(customProviderModule, { dir })]
      : [];

const getCheckerInput = (checker: string, dir: string) => {
  if (checker === 'tsc') return toDependency('typescript');
  if (checker === 'vue-tsc') return toDependency(checker);
  if (isInNodeModulesBin(checker)) return toBinary(extractBinary(checker));
  if (checker.startsWith('.') || isAbsolute(checker)) return toModule(checker, { dir });
  return toBinary(checker);
};

const isProjectConfig = (project: string | VitestProject): project is VitestProjectConfig =>
  typeof project === 'object' && !(project instanceof Promise);

const findConfigDependencies = (localConfig: ViteConfig, options: PluginOptions, vitestRoot: string) => {
  const testConfig = localConfig.test;

  if (!testConfig) return [];

  const env = testConfig.environment;
  const environments =
    env && env !== 'node' ? (isInternal(env) || isAbsolute(env) ? [toModule(env)] : [toEnvDependency(env)]) : [];
  const reporters = getExternalReporters(testConfig.reporters).map(specifier =>
    isInternal(specifier) || isAbsolute(specifier) ? toModule(specifier, { dir: vitestRoot }) : toDependency(specifier)
  );

  const hasCoverage = testConfig.coverage && (testConfig.coverage.enabled !== false || testConfig.coverage.provider);
  const coverage = hasCoverage
    ? getCoverageInputs(testConfig.coverage?.provider ?? 'v8', testConfig.coverage?.customProviderModule, vitestRoot)
    : [];

  const setupFiles = [testConfig.setupFiles ?? []].flat().map(specifier => toModule(specifier, { dir: vitestRoot }));
  const snapshotEnvironment = testConfig.snapshotEnvironment
    ? [toModule(testConfig.snapshotEnvironment, { dir: vitestRoot })]
    : [];
  const snapshotSerializers = (testConfig.snapshotSerializers ?? []).map(specifier =>
    toModule(specifier, { dir: vitestRoot })
  );
  const globalSetup = [testConfig.globalSetup ?? []].flat().map(specifier => toModule(specifier, { dir: vitestRoot }));
  const runner = testConfig.runner ? [toModule(testConfig.runner, { dir: vitestRoot })] : [];
  const diff = typeof testConfig.diff === 'string' ? [toModule(testConfig.diff, { dir: vitestRoot })] : [];
  const checker = testConfig.typecheck?.checker ? [getCheckerInput(testConfig.typecheck.checker, vitestRoot)] : [];

  const workspaceDependencies: Input[] = [];
  if (testConfig.workspace !== undefined) {
    for (const workspaceConfig of testConfig.workspace) {
      workspaceDependencies.push(...findConfigDependencies(workspaceConfig, options, vitestRoot));
    }
  }

  return [
    ...environments,
    ...reporters,
    ...coverage,
    ...setupFiles,
    ...snapshotEnvironment,
    ...snapshotSerializers,
    ...globalSetup,
    ...runner,
    ...diff,
    ...checker,
    ...workspaceDependencies,
  ];
};

const getOptimizeDepsIncludePackageName = (specifier: string) => {
  const separatorIndex = specifier.indexOf('>');
  const id = (separatorIndex === -1 ? specifier : specifier.slice(0, separatorIndex)).trim();
  return getPackageNameFromModuleSpecifier(id);
};

const getConfigs = async (localConfig: ViteConfigOrFn | VitestWorkspaceConfig, options: PluginOptions) => {
  const configs: ViteConfig[] = [];
  for (const config of [localConfig].flat()) {
    if (config && typeof config !== 'string') {
      if (typeof config === 'function') {
        let calledProjectFunctions = false;
        for (const env of getConfigEnvs(options)) {
          const ssrVariants =
            env.command === 'build' && env.isSsrBuild === undefined ? [undefined, false, true] : [env.isSsrBuild];
          for (const isSsrBuild of ssrVariants) {
            const cfg = await config({ ...env, isSsrBuild, ssrBuild: isSsrBuild });
            configs.push(cfg, ...(await getProjectConfigs(cfg, !calledProjectFunctions)));
            calledProjectFunctions ||= cfg.test?.projects?.some(project => typeof project === 'function') ?? false;
          }
        }
      } else {
        configs.push(config, ...(await getProjectConfigs(config)));
      }
    }
  }
  return configs;
};

// Vitest calls project functions once, with this env
const projectEnv: ConfigEnv = { command: 'serve', mode: 'test', isPreview: false, isSsrBuild: false };

const getProjectConfigs = async (config: ViteConfig, isCallFunctions = true) => {
  const configs: ViteConfig[] = [];
  if (config.test?.projects) {
    for (const project of config.test.projects) {
      if (typeof project === 'function') {
        if (isCallFunctions) configs.push(await project(projectEnv));
      } else if (typeof project !== 'string') configs.push(await project);
    }
  }
  return configs;
};

export const resolveConfig: ResolveConfig<ViteConfigOrFn | VitestWorkspaceConfig> = async (localConfig, options) => {
  const inputs = new Set<Input>();
  const lintInputs: Input[] = [];

  inputs.add(toEntry(join(options.cwd, 'src/vite-env.d.ts')));

  const configs = await getConfigs(localConfig, options);

  if (options.enabledPlugins.includes('vite-plus')) {
    for (const input of getTaskInputs(configs, options)) inputs.add(input);
    for (const input of getPackInputs(configs, options)) inputs.add(input);
  }

  const patterns = new Set<string>();
  for (const cfg of configs) {
    for (const project of cfg.test?.projects ?? []) {
      if (typeof project === 'string') patterns.add(project);
      else if (isProjectConfig(project) && typeof project.extends === 'string')
        inputs.add(toConfig('vitest', project.extends));
    }
  }

  if (patterns.size > 0) {
    const projectPatterns = [...patterns];
    const files = _glob({ cwd: options.cwd, patterns: projectPatterns, gitignore: false });
    const dirs = _dirGlob({ cwd: options.cwd, patterns: projectPatterns });
    for (const file of files) {
      if (projectConfigFile.test(basename(file))) inputs.add(toConfig('vitest', file));
    }
    for (const dir of dirs) {
      const projectRoot = toAbsolute(dir, options.cwd);
      const configFile = findConfigFile(projectRoot);
      if (configFile) inputs.add(toConfig('vitest', configFile));
    }
  }

  const addAliases = (aliasOptions: AliasOptions) => {
    for (const input of getAliasInputs(aliasOptions, options.cwd)) inputs.add(input);
  };

  const seenRoots = new Set<string>();
  const inheritedRoots = new Map<ViteConfig, string>();

  for (const cfg of configs) {
    const lint = cfg.lint;
    if (lint && options.enabledPlugins.includes('oxlint')) {
      for (const input of resolveExtendedConfig(lint, options.configFilePath)) lintInputs.push(input);
    }

    const viteRoot = toAbsolute(cfg.root ?? '.', options.cwd);
    const publicDir = cfg.publicDir === false ? undefined : toPosix(cfg.publicDir ?? 'public');
    if (!seenRoots.has(viteRoot)) {
      seenRoots.add(viteRoot);
      for (const input of getIndexHtmlInputs(viteRoot, publicDir)) inputs.add(input);
    }

    const testRoot =
      cfg.test?.root || !options.isResolvedConfigFile
        ? toAbsolute(cfg.test?.root ?? '.', options.cwd)
        : toAbsolute('.', options.configFileDir);
    const inheritedRoot = cfg.test?.root || cfg.root ? undefined : inheritedRoots.get(cfg);
    // Vitest falls back to the top-level root, but file projects get their config directory as root
    const vitestRoot =
      inheritedRoot ??
      (!cfg.test?.root && cfg.root && !options.isResolvedConfigFile ? toAbsolute(cfg.root, options.cwd) : testRoot);
    const dir = cfg.test?.dir ? toAbsolute(cfg.test.dir, testRoot) : vitestRoot;
    for (const project of cfg.test?.projects ?? []) {
      if (isProjectConfig(project)) inheritedRoots.set(project, vitestRoot);
    }

    if (cfg.test || options.pluginName === 'vitest') {
      if (cfg.test?.include) {
        for (const dependency of cfg.test.include) dependency[0] !== '!' && inputs.add(toEntry(join(dir, dependency)));
      } else {
        for (const dependency of options.config.entry ?? testEntry) inputs.add(toEntry(join(dir, dependency)));
      }
      const benchmarkInclude = cfg.test?.benchmark?.include ?? (cfg.test?.include ? benchmark : []);
      for (const dependency of benchmarkInclude) dependency[0] !== '!' && inputs.add(toEntry(join(dir, dependency)));
      const typecheckInclude = cfg.test?.typecheck?.include ?? (cfg.test?.include ? typecheck : []);
      for (const dependency of typecheckInclude) dependency[0] !== '!' && inputs.add(toEntry(join(dir, dependency)));
      if (!options.config.entry) for (const dependency of mocks) inputs.add(toEntry(join(vitestRoot, dependency)));

      if (cfg.test?.alias) addAliases(cfg.test.alias);
      const browser = cfg.test?.browser;
      if (browser && browser.enabled !== false) {
        const testers = new Set<string>();
        const instances = browser.instances?.length ? browser.instances : [{}];
        for (const instance of instances) {
          const path = instance.testerHtmlPath ?? browser.testerHtmlPath;
          if (path) testers.add(path);
          for (const file of arrayify(instance.setupFiles)) inputs.add(toModule(file, { dir: vitestRoot }));
          for (const pattern of instance.include ?? []) {
            if (pattern[0] !== '!') inputs.add(toEntry(join(dir, pattern)));
          }
        }
        for (const path of testers) inputs.add(toEntryPath(toPosix(path), { dir: vitestRoot }));
        if (testers.size && !options.isProduction && vitestRoot !== viteRoot) {
          inputs.add(toRootAlias(vitestRoot, publicDir));
        }
      }
    }

    if (cfg.resolve?.alias) addAliases(cfg.resolve.alias);
    for (const input of getScssAdditionalDataInputs(cfg, options.cwd)) inputs.add(input);
    const ssrExternal = cfg.ssr?.external;
    if (Array.isArray(ssrExternal)) {
      for (const dependency of ssrExternal) {
        if (typeof dependency === 'string') inputs.add(toDependency(dependency, { optional: true }));
      }
    }
    if (cfg.resolve?.extensions) {
      // Filter out default extensions from resolve.extensions
      const customExtensions = cfg.resolve.extensions.filter(
        ext => ext.startsWith('.') && !DEFAULT_EXTENSIONS.has(ext)
      );

      for (const ext of customExtensions) {
        inputs.add(toEntry(`src/**/*${ext}`));
      }
    }
    for (const dependency of findConfigDependencies(cfg, options, vitestRoot)) inputs.add(dependency);

    for (const { input, build, resolve, optimizeDeps } of [cfg, ...Object.values(cfg.environments ?? {})]) {
      for (const dependency of resolve?.dedupe ?? []) inputs.add(toDependency(dependency, { optional: true }));
      const external = resolve?.external;
      if (Array.isArray(external)) {
        for (const dependency of external) inputs.add(toDependency(dependency, { optional: true }));
      }
      for (const dependency of optimizeDeps?.include ?? []) {
        const packageName = getOptimizeDepsIncludePackageName(dependency);
        if (packageName) inputs.add(toDependency(packageName, { optional: true }));
      }

      for (const _input of [input ?? [], (build?.rolldownOptions ?? build?.rollupOptions)?.input ?? []]) {
        const inputSpecifiers =
          typeof _input === 'string' ? [_input] : Array.isArray(_input) ? _input : Object.values(_input).flat();
        for (const specifier of inputSpecifiers) {
          const resolved = toAbsolute(toPosix(specifier), viteRoot);
          inputs.add(toEntryPath(resolved, { production: true }));
        }
      }

      const _entry = build?.lib?.entry ?? [];
      const entries =
        typeof _entry === 'string' ? [_entry] : Array.isArray(_entry) ? _entry : Object.values(_entry).flat();
      const deps = entries
        .map(specifier => toAbsolute(specifier, viteRoot))
        .map(id => toEntryPath(id, { production: true }));
      for (const dependency of deps) inputs.add(dependency);

      if (typeof build?.ssr === 'string' && build.ssr) {
        inputs.add(toEntryPath(toAbsolute(toPosix(build.ssr), viteRoot), { production: true }));
      }
    }
  }

  if (lintInputs.length > 0) {
    filterTransitiveDependencies(lintInputs, options.configFilePath);
    for (const input of lintInputs) inputs.add(input);
  }

  return Array.from(inputs);
};

const getRoots = ({ configArgs = [], cwd: packageDir, getManifest, manifest }: PluginOptions) => {
  const roots: { dir: string; configFilePath: string | undefined }[] = [];
  for (const { args, cwd } of configArgs) {
    if (!args.root) continue;
    const dir = join(toAbsolute(args.root, cwd), '.');
    if (getManifest(dir) !== manifest) continue;
    const configFilePath = args.config ? toAbsolute(args.config, dir) : findConfigFile(dir);
    if (!configFilePath || (dir !== packageDir && isSameOrAncestor(dir, configFilePath)))
      roots.push({ dir, configFilePath });
  }
  return roots;
};

const resolveVitestConfig: typeof resolveConfig = (localConfig, options) => {
  const root = getRoots(options).find(root => root.configFilePath === options.configFilePath);
  const rootOptions = root && { cwd: root.dir, isResolvedConfigFile: false };
  return resolveConfig(localConfig, { ...options, configArgs: undefined, ...rootOptions });
};

const resolve: Resolve = options => {
  const inputs: Input[] = [];
  for (const { dir, configFilePath } of getRoots(options)) {
    if (configFilePath) inputs.push(toConfig('vitest', configFilePath));
    else for (const id of options.config.entry ?? entry) inputs.push(toEntry(id, { dir }));
  }
  return inputs;
};

const args: Args = {
  config: true,
  passToConfig: true,
  alias: { root: ['r'] },
  resolveInputs: (parsed: ParsedArgs, { cwd }) => {
    const inputs: Input[] = [];
    const root = toAbsolute(parsed['root'] ?? '.', cwd);
    if (parsed['ui']) inputs.push(toDependency('@vitest/ui', { optional: true }));
    if (typeof parsed['coverage'] === 'object' && parsed['coverage'].provider) {
      const { provider, customProviderModule } = parsed['coverage'];
      inputs.push(...getCoverageInputs(provider, customProviderModule, root));
    } else if (parsed['coverage']) {
      inputs.push(toDependency('@vitest/coverage-v8', { optional: true }));
    }
    if (parsed['reporter']) {
      for (const reporter of getExternalReporters([parsed['reporter']].flat())) {
        inputs.push(isInternal(reporter) ? toModule(reporter, { dir: root }) : toDependency(reporter));
      }
    }
    const env = parsed['environment'];
    if (env && env !== 'node') inputs.push(isInternal(env) ? toModule(env, { dir: root }) : toEnvDependency(env));
    if (typeof parsed['typecheck'] === 'object' && parsed['typecheck'].checker) {
      inputs.push(getCheckerInput(parsed['typecheck'].checker, root));
    }
    return inputs;
  },
};

const registerVisitors: Plugin['registerVisitors'] = ({ ctx, registerVisitor }) => {
  registerVisitor(createMockVisitor(ctx, { module: 'vitest', objects: ['vi'], methods: ['mock'] }));
  registerVisitor(createImportActualVisitor(ctx));
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  entry,
  resolveConfig: resolveVitestConfig,
  resolve,
  args,
  registerVisitors,
};

export default plugin;
