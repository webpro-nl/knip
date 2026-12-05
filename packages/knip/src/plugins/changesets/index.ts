import type { IsPluginEnabled, Plugin, ResolveConfig } from '../../types/config.ts';
import { toModule, toDependency } from '../../util/input.ts';
import { getPackageNameFromFilePath } from '../../util/modules.ts';
import { isInternal } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';
import type { ChangesetsConfig } from './types.ts';

// https://github.com/changesets/changesets/blob/main/docs/config-file-options.md

const title = 'Changesets';

const enablers = ['@changesets/cli'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const isRootOnly = true;

const config = ['.changeset/config.json'];

const resolveConfig: ResolveConfig<ChangesetsConfig> = config => {
  const inputs = [];

  for (const option of [config.changelog, config.commit]) {
    const id = Array.isArray(option) ? option[0] : option;
    if (typeof id === 'string') inputs.push(isInternal(id) ? toModule(id) : toDependency(id));
  }

  if (config.$schema?.includes('node_modules/')) {
    const packageName = getPackageNameFromFilePath(config.$schema);
    if (packageName) inputs.push(toDependency(packageName));
  }

  return inputs;
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  isRootOnly,
  config,
  resolveConfig,
};

export default plugin;
