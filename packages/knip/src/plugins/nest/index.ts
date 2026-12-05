import type { IsPluginEnabled, Plugin, ResolveConfig } from '../../types/config.ts';
import { type Input, toDependency, toEntry } from '../../util/input.ts';
import { join } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';
import type { NestConfig } from './types.ts';

// https://docs.nestjs.com

const title = 'Nest';

const enablers = [/^@nestjs\/.*/];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['nest-cli.json', '.nestcli.json', '.nest-cli.json', 'nest.json'];

const resolveConfig: ResolveConfig<NestConfig> = async (config, options) => {
  const inputs: Input[] = config?.collection ? [toDependency(config.collection)] : [];
  for (const project of Object.values(config?.projects ?? {})) {
    if (project.type === 'library' || !project.sourceRoot) continue;
    const entryFile = project.entryFile ?? config.entryFile ?? 'main';
    const pattern = join(options.configFileDir, project.sourceRoot, `${entryFile}.{js,ts}`);
    inputs.push(toEntry(pattern, { production: true }));
  }
  return inputs;
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  resolveConfig,
};

export default plugin;
