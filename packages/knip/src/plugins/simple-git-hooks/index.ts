import type { IsPluginEnabled, Plugin, ResolveConfig } from '../../types/config.ts';
import type { Input } from '../../util/input.ts';
import { toDependency } from '../../util/input.ts';
import { hasDependency } from '../../util/plugin.ts';
import type { SimpleGitHooksConfig } from './types.ts';

// https://github.com/toplenboren/simple-git-hooks

const title = 'simple-git-hooks';

const enablers = ['simple-git-hooks'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['.simple-git-hooks.{js,cjs,mjs,json}', 'simple-git-hooks.{js,cjs,mjs,json}', 'package.json'];

// https://github.com/toplenboren/simple-git-hooks/blob/39b29bb8797a29bd62985976975d0751878d36b4/simple-git-hooks.js#L8-L37
const hooks = [
  'applypatch-msg',
  'pre-applypatch',
  'post-applypatch',
  'pre-commit',
  'pre-merge-commit',
  'prepare-commit-msg',
  'commit-msg',
  'post-commit',
  'pre-rebase',
  'post-checkout',
  'post-merge',
  'pre-push',
  'pre-receive',
  'update',
  'proc-receive',
  'post-receive',
  'post-update',
  'reference-transaction',
  'push-to-checkout',
  'pre-auto-gc',
  'post-rewrite',
  'sendemail-validate',
  'fsmonitor-watchman',
  'p4-changelist',
  'p4-prepare-changelist',
  'p4-post-changelist',
  'p4-pre-submit',
  'post-index-change',
];

const resolveConfig: ResolveConfig<SimpleGitHooksConfig> = async (config, options) => {
  if (options.isProduction) return [];

  if (typeof config === 'function') config = config();

  if (!config) return [];

  const inputs = new Set<Input>();

  for (const hook of hooks) {
    const script = config[hook];
    if (typeof script === 'string') for (const id of options.getInputsFromScripts(script)) inputs.add(id);
  }

  return [toDependency('simple-git-hooks'), ...Array.from(inputs)];
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  resolveConfig,
};

export default plugin;
