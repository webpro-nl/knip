import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { arrayify } from '../../util/array.ts';
import { type Input, toConfig, toDependency, toEntry, toEntryPath } from '../../util/input.ts';
import type { ParsedArgs } from '../../util/parse-args.ts';
import { join } from '../../util/path.ts';
import type { NestConfig } from './types.ts';

// https://docs.nestjs.com
// https://docs.nestjs.com/fundamentals/testing#end-to-end-testing
// https://github.com/nestjs/nest-cli/blob/12.1.0/commands/start.command.ts
// https://github.com/nestjs/nest-cli/blob/12.1.0/actions/start.action.ts

const title = 'Nest';

const enablers = [/^@nestjs\/.*/];

// https://docs.nestjs.com/fundamentals/lifecycle-events
const classMembers = {
  names: [
    'onModuleInit',
    'onApplicationBootstrap',
    'onModuleDestroy',
    'beforeApplicationShutdown',
    'onApplicationShutdown',
  ],
  decorators: [/^@nestjs\//, 'class-transformer', 'class-validator', 'typeorm'],
};

const config = ['nest-cli.json', '.nestcli.json', '.nest-cli.json', 'nest.json'];

const entry = ['**/*.e2e-spec.{js,ts}'];

const getEntryFile = (args: ParsedArgs) => arrayify(args.entryFile).at(-1);

const resolveConfig: ResolveConfig<NestConfig> = async (config, options) => {
  const inputs: Input[] = config?.collection ? [toDependency(config.collection)] : [];
  if (!options.config.entry) for (const id of entry) inputs.push(toEntry(id));
  const entryFile = config?.entryFile ?? 'main';
  const sourceRoot = config?.sourceRoot ?? 'src';
  inputs.push(toEntry(join(options.cwd, sourceRoot, `${entryFile}.{js,ts}`), { production: true }));
  inputs.push(toEntry(join(options.cwd, `${entryFile}.{js,ts}`), { production: true }));
  for (const project of Object.values(config?.projects ?? {})) {
    if (project.type === 'library' || !project.sourceRoot) continue;
    const pattern = `${project.entryFile ?? entryFile}.{js,ts}`;
    inputs.push(toEntry(join(options.configFileDir, project.sourceRoot, pattern), { production: true }));
    inputs.push(toEntry(join(options.cwd, pattern), { production: true }));
  }
  for (const { args } of options.configArgs ?? []) {
    const entryFile = getEntryFile(args);
    if (entryFile) inputs.push(toEntryPath(join(options.cwd, sourceRoot, entryFile)));
  }
  return inputs;
};

const args: Args = {
  string: ['config'],
  alias: { config: ['c'] },
  passToConfig: true,
  resolveInputs: (parsed, { cwd }) => {
    if (parsed._[0] !== 'start' && parsed._[0] !== 'build') return [];
    const configFile = arrayify(parsed.config).at(-1);
    const entryFile = getEntryFile(parsed);
    const inputs: Input[] = configFile ? [toConfig('nest', configFile)] : [];
    if (entryFile) inputs.push(toEntryPath(join(cwd, 'src', entryFile)), toEntryPath(join(cwd, entryFile)));
    return inputs;
  },
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  entry,
  resolveConfig,
  args,
  classMembers,
};

export default plugin;
