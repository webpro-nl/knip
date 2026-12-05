import type { IsPluginEnabled, Plugin, ResolveConfig } from '../../types/config.ts';
import { getGitHookPaths } from '../../util/git.ts';
import { toDependency } from '../../util/input.ts';
import { hasDependency } from '../../util/plugin.ts';

// https://typicode.github.io/husky

const title = 'husky';

const enablers = ['husky'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const isRootOnly = true;

// husky v9 registers hooks in .husky/_/, so need to set "false" here to get same lookup as in v8
const gitHookPaths = getGitHookPaths('.husky', false);

// Add patterns for both v8 and v9 because we can't know which version is installed at this point
const config = [...gitHookPaths, 'package.json'];

const resolveConfig: ResolveConfig = (script, options) => {
  if (!script || options.isProduction) return [];

  if (options.configFileName === 'package.json') {
    const hooks = script.hooks;
    if (hooks) {
      const scripts: string[] = Object.values(hooks);
      return [toDependency('husky'), ...options.getInputsFromScripts(scripts, { ...options })];
    }
  }

  // Git runs hooks from the repository root
  const inputs = options.getInputsFromScripts(String(script), { optionalBinaries: true });
  return inputs.map(input => ({ ...input, dir: input.dir ?? options.cwd }));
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
