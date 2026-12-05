import type { IsPluginEnabled, Plugin, ResolveConfig } from '../../types/config.ts';
import { toDependency, toEntry } from '../../util/input.ts';
import { hasDependency } from '../../util/plugin.ts';
import type { AvaConfig } from './types.ts';

// https://github.com/avajs/ava/blob/main/docs/06-configuration.md

const title = 'Ava';

const enablers = ['ava'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['ava.config.{js,cjs,mjs}', 'package.json'];

const entry = [
  'test.{js,cjs,mjs,ts}',
  '{src,source}/test.{js,cjs,mjs,ts}',
  '**/__tests__/**/*.{js,cjs,mjs,ts}',
  '**/*.spec.{js,cjs,mjs,ts}',
  '**/*.test.{js,cjs,mjs,ts}',
  '**/test-*.{js,cjs,mjs,ts}',
  '**/test/**/*.{js,cjs,mjs,ts}',
  '**/tests/**/*.{js,cjs,mjs,ts}',
  '!**/__tests__/**/__{helper,fixture}?(s)__/**/*',
  '!**/test?(s)/**/{helper,fixture}?(s)/**/*',
];

const resolveConfig: ResolveConfig<AvaConfig> = async (localConfig, options) => {
  if (typeof localConfig === 'function') localConfig = localConfig();

  const files = (localConfig?.files ?? entry).map(id => toEntry(id));
  const nodeArgs = localConfig.nodeArguments ?? [];
  const requireArgs = (localConfig.require ?? []).map(require => `--require ${require}`);
  const fakeCommand = `node ${nodeArgs.join(' ')} ${requireArgs.join(' ')}`;

  const inputs = files.concat(options.getInputsFromScripts(fakeCommand, { optionalBinaries: true }));
  if (Object.hasOwn(localConfig, 'typescript')) inputs.push(toDependency('@ava/typescript'));
  return inputs;
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  entry,
  resolveConfig,
};

export default plugin;
