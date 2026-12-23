import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { arrayify } from '../../util/array.ts';
import { type Input, toConfig, toDependency, toEntry } from '../../util/input.ts';
import { join } from '../../util/path.ts';
import type { NestConfig } from './types.ts';

// https://docs.nestjs.com
// https://github.com/nestjs/nest-cli/blob/12.1.0/commands/start.command.ts
// https://github.com/nestjs/nest-cli/blob/12.1.0/actions/start.action.ts

const title = 'Nest';

const enablers = [/^@nestjs\/.*/];

const config = ['nest-cli.json', '.nestcli.json', '.nest-cli.json', 'nest.json'];

const resolveConfig: ResolveConfig<NestConfig> = async (config, options) => {
  const inputs: Input[] = config?.collection ? [toDependency(config.collection)] : [];
  const entryFile = config?.entryFile ?? 'main';
  inputs.push(toEntry(join(options.cwd, config?.sourceRoot ?? 'src', `${entryFile}.{js,ts}`), { production: true }));
  inputs.push(toEntry(join(options.cwd, `${entryFile}.{js,ts}`), { production: true }));
  for (const project of Object.values(config?.projects ?? {})) {
    if (project.type === 'library' || !project.sourceRoot) continue;
    const pattern = `${project.entryFile ?? entryFile}.{js,ts}`;
    inputs.push(toEntry(join(options.configFileDir, project.sourceRoot, pattern), { production: true }));
    inputs.push(toEntry(join(options.cwd, pattern), { production: true }));
  }
  return inputs;
};

const args: Args = {
  string: ['config'],
  alias: { config: ['c'] },
  resolveInputs: parsed => {
    if (parsed._[0] !== 'start' && parsed._[0] !== 'build') return [];
    const configFile = arrayify(parsed.config).at(-1);
    return configFile ? [toConfig('nest', configFile)] : [];
  },
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
  args,
};

export default plugin;
