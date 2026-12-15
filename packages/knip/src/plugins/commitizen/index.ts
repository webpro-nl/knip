import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { toModule, toDependency } from '../../util/input.ts';
import { isInternal } from '../../util/path.ts';
import type { CommitizenConfig } from './types.ts';

// https://github.com/commitizen/cz-cli

const title = 'Commitizen';

const enablers = ['commitizen'];

const isRootOnly = true;

const packageJsonPath = 'config.commitizen';

const config = ['.czrc', '.cz.json', 'package.json'];

const resolveConfig: ResolveConfig<CommitizenConfig> = (config, options) => {
  if (!config.path) return [];
  return [isInternal(config.path) ? toModule(config.path, { dir: options.cwd }) : toDependency(config.path)];
};

const plugin: Plugin = {
  title,
  enablers,
  isRootOnly,
  packageJsonPath,
  config,
  resolveConfig,
};

export default plugin;
