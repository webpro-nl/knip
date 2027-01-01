import type { ParsedArgs } from '../../util/parse-args.ts';
import type { Plugin, Resolve, ResolveConfig } from '../../types/config.ts';
import type { PluginName } from '../../types/PluginNames.ts';
import { compact } from '../../util/array.ts';
import { isFile, loadJSON } from '../../util/fs.ts';
import { type Input, isBinary, toConfig, toModule, toEntryPath, toDependency } from '../../util/input.ts';
import { get } from '../../util/object.ts';
import { dirname, isInternal, join, relative, toAbsolute } from '../../util/path.ts';
import { substringBefore } from '../../util/string.ts';
import { getBuilderEntries } from '../angular/helpers.ts';
import type { NxCollection, NxConfigRoot, NxProjectConfiguration } from './types.ts';

// https://github.com/nrwl/nx/blob/24.1.1/packages/nx/src/command-line/run/executor-utils.ts#L76-L100
// https://github.com/nrwl/nx/blob/24.1.1/packages/nx/src/utils/package-json.ts#L195-L200
// https://github.com/nrwl/nx/blob/24.1.1/packages/nx/src/command-line/migrate/execute-migration.ts#L570-L593
// https://github.com/nrwl/nx/blob/24.1.1/packages/nx/src/command-line/generate/generator-utils.ts#L98-L135

const title = 'Nx';

const enablers = ['nx', /^@nrwl\//, /^@nx\//];

const config = ['nx.json', '**/project.json', 'package.json'];

const angularBuilderPackages = new Set([
  '@angular-builders/custom-webpack',
  '@angular-devkit/build-angular',
  '@angular/build',
  '@nrwl/angular',
  '@nx/angular',
  'ngx-build-plus',
]);

const findNxDependenciesInNxJson: ResolveConfig<NxConfigRoot> = async localConfig => {
  const targetsDefault = localConfig.targetDefaults
    ? Object.keys(localConfig.targetDefaults)
        // Ensure we only grab executors from plugins instead of manual targets
        // Limiting to scoped packages to ensure we don't have false positives
        .filter(it => it.includes(':') && it.startsWith('@'))
        .map(it => substringBefore(it, ':'))
    : [];

  const plugins =
    localConfig.plugins && Array.isArray(localConfig.plugins)
      ? localConfig.plugins
          .map(value => (typeof value === 'string' ? value : value.plugin))
          .filter(value => value !== undefined)
      : [];

  const generators = localConfig.generators
    ? Object.keys(localConfig.generators)
        .filter(value => value !== undefined)
        .map(value => substringBefore(value, ':'))
    : [];

  return [
    ...compact([...targetsDefault, ...generators]).map(id => toDependency(id)),
    ...compact(plugins).map(id => (isInternal(id) ? toModule(id) : toDependency(id))),
  ];
};

const resolveConfig: ResolveConfig<NxProjectConfiguration | NxConfigRoot> = async (localConfig, options) => {
  const { configFileName } = options;

  if (configFileName === 'nx.json') {
    return findNxDependenciesInNxJson(localConfig as NxConfigRoot, options);
  }

  const config = localConfig as NxProjectConfiguration;

  const targets = config.targets ? Object.values(config.targets) : [];

  const executors = targets
    .map(target => target?.executor)
    .filter(executor => executor && !executor.startsWith('.'))
    .map(executor => executor && substringBefore(executor, ':'));

  const expand = (value: string) =>
    value.replaceAll('{projectRoot}', options.configFileDir).replaceAll('{workspaceRoot}', options.rootCwd);

  const resolveTargetCwd = (targetCwd: string | undefined) => {
    if (targetCwd) return toAbsolute(expand(targetCwd), options.rootCwd);
    return configFileName === 'package.json' ? options.rootCwd : options.cwd;
  };

  const inputs = targets
    .filter(target => target.executor === 'nx:run-commands' || target.command)
    .flatMap(target => [
      { ...target.options, command: target.command || target.options?.command },
      ...Object.values(target.configurations ?? {}).map(config => ({ cwd: target.options?.cwd, ...config })),
    ])
    .flatMap(({ command, commands = [], cwd: targetCwd }) => {
      const scripts = command
        ? [[command].flat().join(' ')]
        : commands.map(commandConfig => (typeof commandConfig === 'string' ? commandConfig : commandConfig.command));
      const cwd = resolveTargetCwd(targetCwd);
      // Relative roots keep a cwd with spaces or parentheses out of the command
      const expandRelative = (script: string) =>
        script
          .replaceAll('{projectRoot}', relative(cwd, options.configFileDir))
          .replaceAll('{workspaceRoot}', relative(cwd, options.rootCwd));
      const scriptInputs = options.getInputsFromScripts(scripts.map(expandRelative), { cwd });
      const binaryDir = targetCwd ? cwd : options.cwd;
      for (const input of scriptInputs) {
        if (!input.dir || input.dir === cwd) input.dir = isBinary(input) ? binaryDir : cwd;
      }
      return scriptInputs;
    });

  const toTargetConfig = (pluginName: PluginName, specifier: string) =>
    toConfig(pluginName, expand(specifier), { dir: options.rootCwd });

  const configInputs = targets.flatMap(target => {
    const opts = target.options;
    if (!opts) return [];

    const configs = [];

    if ('eslintConfig' in opts && typeof opts.eslintConfig === 'string') {
      configs.push(toTargetConfig('eslint', opts.eslintConfig));
    }

    if ('jestConfig' in opts && typeof opts.jestConfig === 'string') {
      configs.push(toTargetConfig('jest', opts.jestConfig));
    }

    if ('karmaConfig' in opts && typeof opts.karmaConfig === 'string') {
      configs.push(toTargetConfig('karma', opts.karmaConfig));
    }

    if ('tsConfig' in opts && typeof opts.tsConfig === 'string') {
      configs.push(toTargetConfig('typescript', opts.tsConfig));
    }

    if ('vitestConfig' in opts && typeof opts.vitestConfig === 'string') {
      configs.push(toTargetConfig('vitest', opts.vitestConfig));
    }

    if ('webpackConfig' in opts && typeof opts.webpackConfig === 'string') {
      configs.push(toTargetConfig('webpack', opts.webpackConfig));
    }

    return configs;
  });

  const angularBuilderInputs: Input[] = [];
  for (const [targetName, target] of Object.entries(config.targets ?? {})) {
    if (target.executor && angularBuilderPackages.has(substringBefore(target.executor, ':'))) {
      angularBuilderInputs.push(...getBuilderEntries(targetName, target, options.rootCwd, expand));
    }
  }

  return compact([...executors, ...inputs, ...configInputs, ...angularBuilderInputs]).map(id =>
    typeof id === 'string' ? toDependency(id) : id
  );
};

const collections = [
  ['generators', 'schematics'],
  ['executors', 'builders'],
] as const;

const getMigrationsFile = (manifest: unknown) => {
  for (const file of [
    get(manifest, 'migrations'),
    get(manifest, 'nx-migrations.migrations') ?? get(manifest, 'nx-migrations'),
    get(manifest, 'ng-update.migrations') ?? get(manifest, 'ng-update'),
  ]) {
    if (typeof file === 'string' && file.length > 0) return file;
  }
};

const resolve: Resolve = async options => {
  const inputs: Input[] = [];
  for (const [key, alias] of collections) {
    const file = get(options.manifest, key) ?? get(options.manifest, alias);
    if (typeof file !== 'string') continue;
    const filePath = join(options.cwd, file);
    if (!isFile(filePath)) continue;

    const collection: NxCollection = await loadJSON(filePath);
    if (key === 'generators' && Array.isArray(collection.extends)) {
      for (const id of collection.extends) {
        if (typeof id === 'string' && !id.endsWith('.json')) inputs.push(toDependency(id, { production: true }));
      }
    }
    for (const entries of [collection[key], collection[alias]]) {
      for (const entry of Object.values(entries ?? {})) {
        if (!entry || typeof entry !== 'object') continue;
        const hasher = key === 'executors' ? entry.hasher : undefined;
        for (const id of [entry.implementation || entry.factory, entry.batchImplementation, hasher]) {
          if (typeof id === 'string' && id.length > 0) {
            inputs.push(toEntryPath(substringBefore(id, '#'), { dir: dirname(filePath), production: true }));
          }
        }
      }
    }
  }

  const migrationsFile = getMigrationsFile(options.manifest);
  const migrationsFilePath = migrationsFile && join(options.cwd, migrationsFile);
  if (migrationsFilePath && isFile(migrationsFilePath)) {
    const dir = dirname(migrationsFilePath);
    const collection: NxCollection = await loadJSON(migrationsFilePath);
    for (const entries of [collection.generators, collection.schematics]) {
      for (const entry of Object.values(entries ?? {})) {
        if (!entry || typeof entry !== 'object') continue;
        const id = entry.implementation || entry.factory;
        if (typeof id === 'string' && id.length > 0) {
          inputs.push(toEntryPath(substringBefore(id, '#'), { dir, production: true }));
        }
      }
    }
  }

  return inputs;
};

const args = {
  fromArgs: (parsed: ParsedArgs) => (parsed._[0] === 'exec' ? [...parsed._.slice(1), ...(parsed['--'] ?? [])] : []),
};

/** @public */
export const docs = {
  note: `Also see [integrated monorepos](/features/integrated-monorepos) and the note regarding internal workspace dependencies. In an integrated monorepo, add the directory of a local Nx plugin as an [additional workspace](/features/monorepos-and-workspaces#additional-workspaces) so Knip reads its executors, generators and migrations.`,
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
  resolve,
  args,
};

export default plugin;
