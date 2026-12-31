import type { Args } from '../../types/args.ts';
import type { IsPluginEnabled, Plugin, PluginOptions, ResolveConfig } from '../../types/config.ts';
import { arrayify } from '../../util/array.ts';
import { _glob } from '../../util/glob.ts';
import { type Input, toConfig, toModule, toDependency, toEntry } from '../../util/input.ts';
import { extname, isInNodeModules, isInternal, join, normalize, toAbsolute } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';
import { getDependenciesFromConfig } from '../babel/index.ts';
import type { BabelConfigObj } from '../babel/types.ts';
import { builtinReporters, getReportersDependencies, resolveExtensibleConfig, resolveWithPrefix } from './helpers.ts';
import type { JestConfig, JestInitialOptions } from './types.ts';
import { createJestMockVisitor } from './visitors/mock.ts';

// https://jestjs.io/docs/configuration
// https://github.com/jestjs/jest/blob/v30.5.2/packages/jest-cli/src/args.ts

const title = 'Jest';

const enablers = ['jest'];

const isEnabled: IsPluginEnabled = ({ dependencies, manifest }) =>
  hasDependency(dependencies, enablers) || Boolean(manifest.name?.startsWith('jest-presets'));

const configExtensions = ['js', 'ts', 'mjs', 'mts', 'cjs', 'cts', 'json'];

const configPattern = `jest.config.{${configExtensions.join(',')}}`;

const config = [configPattern, 'package.json'];

const mocks = ['**/__mocks__/**/*.[jt]s?(x)'];

const entry = ['**/__tests__/**/*.?(c|m)[jt]s?(x)', '**/?(*.)+(spec|test).?(c|m)[jt]s?(x)', ...mocks];

const rootDirRe = /<rootDir>/;

const circusRunners = new Set(['circus', 'jest-circus', 'jest-circus/runner']);

const isBabelJest = (transformer: [string, unknown]): transformer is [string, BabelConfigObj] =>
  transformer[0] === 'babel-jest';

const isTestProject = (project: JestInitialOptions) =>
  (!project.runner || project.runner === 'jest-runner') &&
  !project.roots &&
  !project.testPathIgnorePatterns &&
  arrayify(project.testMatch).every(pattern => !pattern.startsWith('!'));

const getInlineProjectRootDir = (project: JestInitialOptions, { configFileDir, cwd }: PluginOptions) =>
  typeof project.rootDir === 'string' && project.rootDir
    ? toAbsolute(project.rootDir.replace(rootDirRe, configFileDir), cwd)
    : configFileDir;

const toEnvironment = (testEnvironment: string, rootDir: string) =>
  testEnvironment === 'node'
    ? toDependency('jest-environment-node', { optional: true })
    : testEnvironment === 'jsdom'
      ? toDependency('jest-environment-jsdom')
      : toModule(resolveWithPrefix('jest-environment-', testEnvironment, rootDir));

const resolveDependencies = async (
  config: JestInitialOptions,
  rootDir: string,
  options: PluginOptions
): Promise<Input[]> => {
  if (config?.preset) {
    const { preset } = config;
    if (isInternal(preset)) {
      const presetConfigPath = toAbsolute(preset, rootDir);
      const presetConfig = await resolveExtensibleConfig(presetConfigPath);
      config = Object.assign({}, presetConfig, config);
    }
  }

  const presets = (config.preset ? [config.preset] : []).map(preset =>
    isInternal(preset) ? toAbsolute(preset, rootDir) : join(preset, 'jest-preset')
  );

  const projects: Input[] = [];
  for (const project of config.projects ?? []) {
    if (typeof project === 'string') {
      // Special case: Most Jest config settings can resolve <rootDir> later,
      // but projects support wildcard expansion so should be expanded now.
      //
      // Jest projects may be directories or Jest config paths.
      //
      // Jest uses glob's `{ windowsPathsNoEscape: true }`, which we don't
      // currently implement.
      const pattern = project.replace(rootDirRe, rootDir);
      const files = _glob({ patterns: [pattern, join(pattern, configPattern)], cwd: options.cwd });
      for (const file of files) {
        if (configExtensions.includes(extname(file).slice(1))) projects.push(toConfig('jest', file));
      }
    } else {
      const dir = getInlineProjectRootDir(project, options);
      if (project.testMatch && isTestProject(project)) {
        for (const pattern of arrayify(project.testMatch))
          projects.push(toEntry(pattern.replace(rootDirRe, dir), { dir }));
      }
      const dependencies = await resolveDependencies(project, dir, options);
      for (const dependency of dependencies) {
        dependency.specifier = dependency.specifier.replace(rootDirRe, dir);
        projects.push(dependency);
      }
    }
  }

  const runner = config.runner
    ? [resolveWithPrefix('jest-runner-', typeof config.runner === 'string' ? config.runner : config.runner[0], rootDir)]
    : [];
  const runtime = config.runtime && config.runtime !== 'jest-circus' ? [config.runtime] : [];
  const testRunner =
    config.testRunner && !circusRunners.has(config.testRunner)
      ? [config.testRunner === 'jasmine2' ? 'jest-jasmine2' : config.testRunner]
      : [];
  const environments = config.testEnvironment ? [toEnvironment(config.testEnvironment, rootDir)] : [];
  const resolvers = config.resolver ? [config.resolver] : [];
  const reporters = getReportersDependencies(config, options);
  const watchPlugins =
    config.watchPlugins?.map(watchPlugin =>
      resolveWithPrefix('jest-watch-', typeof watchPlugin === 'string' ? watchPlugin : watchPlugin[0], rootDir)
    ) ?? [];
  const transform: (string | Input)[] = [];
  for (const transformer of config.transform ? Object.values(config.transform) : []) {
    if (typeof transformer === 'string') {
      transform.push(transformer);
    } else {
      transform.push(transformer[0]);
      if (isBabelJest(transformer)) {
        transform.push(...getDependenciesFromConfig(transformer[1], false));
        const { configFile } = transformer[1];
        if (typeof configFile === 'string')
          transform.push(
            toConfig('babel', rootDirRe.test(configFile) ? configFile : toAbsolute(configFile, options.cwd))
          );
      }
    }
  }
  const moduleNameMapper = (
    config.moduleNameMapper
      ? Object.values(config.moduleNameMapper).map(mapper => (typeof mapper === 'string' ? mapper : mapper[0]))
      : []
  ).filter(value => !/\$[0-9]/.test(value));

  const testResultsProcessor = config.testResultsProcessor ? [config.testResultsProcessor] : [];
  const snapshotResolver = config.snapshotResolver ? [config.snapshotResolver] : [];
  const snapshotSerializers = config.snapshotSerializers ?? [];
  const prettierPath = config.prettierPath
    ? [toModule(config.prettierPath, isInNodeModules(config.prettierPath) ? { optional: true } : undefined)]
    : [];
  const dependencyExtractor = config.dependencyExtractor ? [config.dependencyExtractor] : [];
  const hasteImpl = config.haste?.hasteImplModulePath ? [config.haste.hasteImplModulePath] : [];
  const testSequencer = config.testSequencer
    ? [resolveWithPrefix('jest-sequencer-', config.testSequencer, rootDir)]
    : [];

  const setupFiles = [...(config.setupFiles ?? []), ...(config.setupFilesAfterEnv ?? [])];
  const globalSetup = config.globalSetup ? [config.globalSetup] : [];
  const globalTeardown = config.globalTeardown ? [config.globalTeardown] : [];

  return [
    ...presets,
    ...projects,
    ...runner,
    ...runtime,
    ...testRunner,
    ...environments,
    ...resolvers,
    ...reporters,
    ...watchPlugins,
    ...setupFiles.map(id => (isInternal(id) ? toAbsolute(id, rootDir) : id)),
    ...transform,
    ...moduleNameMapper,
    ...testResultsProcessor,
    ...snapshotResolver,
    ...snapshotSerializers,
    ...testSequencer,
    ...prettierPath,
    ...dependencyExtractor,
    ...hasteImpl,
    ...globalSetup,
    ...globalTeardown,
  ].map(id => (typeof id === 'string' ? toModule(id) : id));
};

const resolveConfig: ResolveConfig<JestConfig> = async (localConfig, options) => {
  const { configFileDir } = options;
  if (typeof localConfig === 'function') localConfig = await localConfig();
  const rootDir = toAbsolute(localConfig.rootDir ?? configFileDir, configFileDir);
  const replaceRootDir = (name: string) => name.replace(rootDirRe, rootDir);

  const inputs = await resolveDependencies(localConfig, rootDir, options);

  const entries = localConfig.testMatch
    ? arrayify(localConfig.testMatch)
        .map(replaceRootDir)
        .map(id => toEntry(id))
    : entry.map(id => toEntry(id));

  if (localConfig.testMatch && !options.config.entry) entries.push(...mocks.map(id => toEntry(id)));

  const result = inputs.map(dependency => {
    dependency.specifier = normalize(replaceRootDir(dependency.specifier));
    return dependency;
  });

  return entries.concat(result);
};

const args: Args = {
  config: true,
  alias: { testEnvironment: ['env'] },
  resolveInputs: (parsed, { cwd }) => {
    const rootDir = toAbsolute(parsed.rootDir ?? '.', cwd);
    const toId = (id: string) => {
      const value = id.replace(rootDirRe, rootDir);
      return isInternal(value) ? toAbsolute(value, rootDir) : value;
    };
    const inputs: Input[] = [];
    for (const env of arrayify(parsed.testEnvironment)) inputs.push({ ...toEnvironment(toId(env), rootDir), dir: cwd });
    for (const reporter of arrayify(parsed.reporters))
      if (!builtinReporters.has(reporter)) inputs.push(toModule(toId(reporter), { dir: cwd }));
    const modules = [parsed.setupFiles, parsed.setupFilesAfterEnv, parsed.testResultsProcessor].flatMap(arrayify);
    for (const id of modules) inputs.push(toModule(toId(id), { dir: cwd }));
    return inputs;
  },
};

const registerVisitors: Plugin['registerVisitors'] = ({ ctx, registerVisitor }) => {
  registerVisitor(createJestMockVisitor(ctx));
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  entry,
  resolveConfig,
  args,
  registerVisitors,
};

export default plugin;
