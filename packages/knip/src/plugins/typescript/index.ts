import type { ConfigArg } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import type { TsConfigJson } from '../../types/tsconfig-json.ts';
import { compact } from '../../util/array.ts';
import { type Input, toConfig, toModule, toDependency } from '../../util/input.ts';
import type { ParsedArgs } from '../../util/parse-args.ts';
import { isInternal, join, toAbsolute } from '../../util/path.ts';
import { resolveTsNodeConfig } from '../ts-node/index.ts';
import { contentMapperResolvers } from './content-mappers.ts';

// https://www.typescriptlang.org/tsconfig

const title = 'TypeScript';

const enablers = ['typescript', '@typescript/native', '@typescript/native-preview'];

export const config = ['tsconfig.json'];

const resolveContentMappers = (localConfig: TsConfigJson, dir: string) => {
  const inputs: Input[] = [];
  for (const { package: name, options } of localConfig.contentMappers ?? []) {
    inputs.push(toDependency(name));
    const resolveOptions = contentMapperResolvers.get(name);
    if (resolveOptions && options) inputs.push(...resolveOptions(options, dir));
  }
  return inputs;
};

export const resolveConfig: ResolveConfig<TsConfigJson> = (localConfig, options) => {
  const { compilerOptions } = localConfig;

  const extend = localConfig.extends
    ? [localConfig.extends].flat().map(specifier => toConfig(options.pluginName, specifier))
    : [];

  const references =
    localConfig.references?.map(({ path }) =>
      toConfig(
        options.pluginName,
        path.endsWith('.json') ? path : toAbsolute(join(path, 'tsconfig.json'), options.configFileDir)
      )
    ) ?? [];

  const contentMappers = resolveContentMappers(localConfig, options.configFileDir);

  const tsNode =
    localConfig['ts-node'] && options.enabledPlugins.includes('ts-node')
      ? resolveTsNodeConfig(localConfig['ts-node'])
      : [];

  if (!(compilerOptions && localConfig)) return compact([...contentMappers, ...tsNode, ...extend, ...references]);

  const jsx = (compilerOptions?.jsxImportSource ? [compilerOptions.jsxImportSource] : []).map(id =>
    toDependency(id, { production: true, dir: options.cwd, alsoReferenceOwner: true })
  );

  const types = compilerOptions.types?.filter(id => id !== '*') ?? [];
  const plugins = Array.isArray(compilerOptions.plugins) ? compilerOptions.plugins : [];
  const pluginNames = compact(plugins.map(plugin => plugin?.name));
  const transforms = compact(plugins.map(plugin => plugin?.transform));
  const importHelpers = compilerOptions?.importHelpers ? ['tslib'] : [];

  return compact([
    ...contentMappers,
    ...tsNode,
    ...extend,
    ...references,
    ...types.map(id => toModule(id, { isTypeOnly: true, dir: options.cwd, alsoReferenceOwner: true })),
    ...pluginNames.map(id => toDependency(id, { dir: options.cwd, alsoReferenceOwner: true })),
    ...transforms.map(id =>
      toModule(id, { dir: isInternal(id) ? options.configFileDir : options.cwd, alsoReferenceOwner: true })
    ),
    ...importHelpers.map(id => toDependency(id, { production: true, dir: options.cwd, alsoReferenceOwner: true })),
    ...jsx,
  ]);
};

const toConfigPath = (p: string) => (p.endsWith('.json') ? p : join(p, 'tsconfig.json'));

export const args = {
  binaries: ['tsc', 'tsgo'],
  string: ['project'],
  boolean: ['build', 'clean', 'dry', 'force', 'stopBuildOnErrors'],
  alias: { project: ['p'], build: ['b'], verbose: ['v'], dry: ['d'], force: ['f'], watch: ['w'] },
  config: [['project', toConfigPath]] satisfies ConfigArg,
  resolveInputs: (parsed: ParsedArgs, { cwd }: { cwd: string }) =>
    parsed.build ? parsed._.map(String).map(p => toConfig('typescript', toConfigPath(p), { dir: cwd })) : [],
};

const note = `[What's up with that configurable tsconfig.json location?](/reference/faq#whats-up-with-that-configurable-tsconfigjson-location)`;

/** @public */
export const docs = { note };

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
  args,
};

export default plugin;
