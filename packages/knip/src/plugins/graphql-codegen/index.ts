import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { toModule, toEntryPath, toDependency, toEntry } from '../../util/input.ts';
import { get } from '../../util/object.ts';
import type { Manifest } from '../../util/package-json.ts';
import { isInternal, join, normalize, toAbsolute } from '../../util/path.ts';
import type {
  ConfiguredOutput,
  ConfiguredPlugin,
  GraphqlCodegenTypes,
  GraphqlConfigTypes,
  GraphqlProjectsConfigTypes,
  NearOperationFilePresetConfig,
  PresetNames,
} from './types.ts';
import {
  isConfigurationOutput,
  isGraphqlConfigTypes,
  isGraphqlProjectsConfigTypes,
  isNearOperationFilePreset,
} from './types.ts';

// Both use Cosmiconfig with custom searchPlaces - not using helper as a result
// Codegen:
// https://the-guild.dev/graphql/codegen/docs/config-reference/codegen-config
// https://github.com/dotansimha/graphql-code-generator/blob/master/packages/graphql-codegen-cli/src/config.ts
// Config:
// https://the-guild.dev/graphql/config/docs/user/usage#config-search-places

const title = 'GraphQL Codegen';

const enablers = [/^@graphql-codegen\//, 'graphql-config'];

const args = {
  binaries: ['graphql-codegen', 'graphql-code-generator', 'gql-gen', 'graphql-codegen-esm', 'graphql-codegen-cjs'],
  config: true,
  passToConfig: true,
  resolve: ['require'],
  alias: { require: ['r'] },
};

const packageJsonPath: Plugin['packageJsonPath'] = manifest => get(manifest, 'codegen') ?? get(manifest, 'graphql');

const config = [
  'package.json',
  // graphql-codegen config files
  'codegen.{json,yml,yaml,js,ts}',
  '.codegenrc.{json,yml,yaml,js,ts}',
  'codegen.config.js',
  // graphql-config config files
  '.graphqlrc',
  '.graphqlrc.{json,yml,yaml,toml,js,ts}',
  'graphql.config.{json,yml,yaml,toml,js,cjs,ts}',
];

// https://github.com/dotansimha/graphql-code-generator/blob/e07a3620307401e7cf0f1a7d284454341daf4e67/packages/graphql-codegen-cli/src/plugins.ts#L8-L18
const getPluginPackageName = (name: string, manifest: Manifest) => {
  if (name.startsWith('@') || name.includes('codegen-')) return name;
  const candidates = [
    `@graphql-codegen/${name}`,
    `@graphql-codegen/${name}-template`,
    `@graphql-codegen/${name}-plugin`,
    `graphql-codegen-${name}`,
    `graphql-codegen-${name}-template`,
    `graphql-codegen-${name}-plugin`,
    `codegen-${name}`,
    `codegen-${name}-template`,
    name,
  ];
  return candidates.find(id => id !== 'typescript' && manifest.allDependencies.has(id)) ?? candidates[0];
};

// https://the-guild.dev/graphql/codegen/docs/presets/near-operation-file
const getOutputInput = (output: string, outputConfig: ConfiguredOutput | ConfiguredPlugin[], dir: string) => {
  if (isConfigurationOutput(outputConfig) && isNearOperationFilePreset(outputConfig.preset)) {
    const presetConfig: NearOperationFilePresetConfig = outputConfig.presetConfig ?? {};
    const { folder = '', extension = '.generated.ts', fileName = '*', filePerOperation = false } = presetConfig;
    // The preset resolves `folder` against each document's own directory, so a parent-relative folder still
    // lands below the output directory: keep the recursive match and drop the leading `..` segments
    const subfolder = normalize(folder)
      .split('/')
      .filter(segment => segment !== '' && segment !== '.' && segment !== '..');
    return toEntry(join(dir, output, '**', ...subfolder, `${filePerOperation ? '*' : fileName}${extension}`), {
      production: true,
    });
  }
  return output.endsWith('/')
    ? toEntry(join(dir, `${output}**`), { production: true })
    : toEntryPath(output, { production: true, dir });
};

const resolveConfig: ResolveConfig<GraphqlCodegenTypes | GraphqlConfigTypes | GraphqlProjectsConfigTypes> = (
  config,
  options
) => {
  const codegenConfigs = isGraphqlProjectsConfigTypes(config)
    ? Object.values(config.projects).flatMap(project => project.extensions?.codegen ?? [])
    : isGraphqlConfigTypes(config)
      ? [config.extensions?.codegen]
      : [config];
  const generateConfigs = codegenConfigs.filter((config): config is GraphqlCodegenTypes => Boolean(config?.generates));
  const generateSet = generateConfigs.flatMap(config => Object.values(config.generates));

  // https://github.com/dotansimha/graphql-code-generator/blob/9c88b5fea6a5582aadabf87dbc059a709cbf80a3/packages/graphql-codegen-cli/src/config.ts
  // Outputs are relative to the directory of a graphql-config file, or else to the working directory of the command
  const command = options.configArgs?.find(
    ({ args, cwd }) => typeof args.config === 'string' && toAbsolute(args.config, cwd) === options.configFilePath
  );
  const isGraphqlConfig = isGraphqlProjectsConfigTypes(config) || isGraphqlConfigTypes(config);
  const outputDir = isGraphqlConfig ? options.configFileDir : (command?.cwd ?? options.cwd);

  const outputs = generateConfigs
    .flatMap(config => Object.entries(config.generates))
    .map(([output, outputConfig]) => getOutputInput(output, outputConfig, outputDir));

  const configurationOutput = generateSet.filter(isConfigurationOutput);

  const presets = configurationOutput
    .map(configOutput => (configOutput.preset ? configOutput.preset : undefined))
    .filter((preset): preset is PresetNames => typeof preset === 'string')
    .map(presetName =>
      // https://github.com/dotansimha/graphql-code-generator/blob/master/packages/graphql-codegen-cli/src/presets.ts#L8-L11
      isInternal(presetName)
        ? toModule(presetName, { dir: options.cwd })
        : presetName.startsWith('@graphql-codegen/')
          ? presetName
          : `@graphql-codegen/${presetName}${presetName.endsWith('-preset') ? '' : '-preset'}`
    );

  const flatPlugins = generateSet
    .filter((config): config is ConfiguredPlugin => !isConfigurationOutput(config))
    .flatMap(item => Object.keys(item))
    .map(plugin => getPluginPackageName(plugin, options.manifest));

  const nestedPlugins = configurationOutput
    .flatMap(configOutput => (configOutput.plugins ? configOutput.plugins : []))
    .flatMap(plugin => {
      if (typeof plugin === 'object') return Object.keys(plugin);
      return [plugin];
    })
    .flatMap(plugin => {
      if (typeof plugin !== 'string') return [];
      if (isInternal(plugin)) return [toEntryPath(plugin, { dir: options.cwd })];
      return [toDependency(getPluginPackageName(plugin, options.manifest))];
    });

  // https://github.com/dotansimha/graphql-code-generator/blob/e07a3620307401e7cf0f1a7d284454341daf4e67/packages/graphql-codegen-cli/src/generate-and-save.ts#L72-L164
  // Root hooks all run, per-output hooks only on file writes; string hooks are shell commands
  const hooks = [
    ...generateConfigs.flatMap(config => Object.values(config.hooks ?? {})),
    ...configurationOutput.flatMap(output => [output.hooks?.beforeOneFileWrite, output.hooks?.afterOneFileWrite]),
  ]
    .flat()
    .filter((hook): hook is string => typeof hook === 'string');

  return [
    ...[...presets, ...flatPlugins, ...nestedPlugins, ...outputs].map(id =>
      typeof id === 'string' ? toDependency(id) : id
    ),
    ...options.getInputsFromScripts(hooks).map(input => ({ ...input, dir: input.dir ?? options.cwd })),
  ];
};

const plugin: Plugin = {
  title,
  args,
  enablers,
  packageJsonPath,
  config,
  resolveConfig,
};

export default plugin;
