import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { parseNodeArgs } from '../../binaries/util.ts';
import { toDependency, toEntry, toModule } from '../../util/input.ts';
import type { AvaConfig } from './types.ts';

// https://github.com/avajs/ava/blob/main/docs/06-configuration.md
// https://github.com/avajs/ava/blob/v8.6.0/lib/cli.js

const title = 'Ava';

const enablers = ['ava'];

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

  // Workers run in the project directory, also for a config file elsewhere (`ava --config test/ava.config.js`)
  const scriptInputs = options.getInputsFromScripts(fakeCommand, { optionalBinaries: true });
  const inputs = files.concat(scriptInputs.map(input => ({ ...input, dir: input.dir ?? options.cwd })));
  if (Object.hasOwn(localConfig, 'typescript')) inputs.push(toDependency('@ava/typescript'));
  return inputs;
};

const args: Args = {
  // `-c` is `--concurrency`
  config: ['config'],
  // AVA keeps the last `--node-arguments` and splits it into arguments
  resolveInputs: parsed => {
    const value = [parsed['node-arguments'] ?? ''].flat().at(-1);
    const { require } = parseNodeArgs(String(value).split(' '));
    return [require ?? []].flat().map(id => toModule(id));
  },
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  entry,
  resolveConfig,
  args,
};

export default plugin;
