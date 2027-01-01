import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { toConfig, toModule, toDependency } from '../../util/input.ts';
import type { StrykerConfig } from './types.ts';

// https://stryker-mutator.io/docs/stryker-js/config-file/
// https://github.com/stryker-mutator/stryker-js/blob/v10.1.1/packages/core/src/di/plugin-creator.ts#L45-L66
// https://github.com/stryker-mutator/stryker-js/blob/v10.1.1/packages/core/src/di/plugin-loader.ts#L104-L127
// https://github.com/stryker-mutator/stryker-js/blob/v10.1.1/packages/vitest-runner/src/vitest-test-runner.ts#L207-L208
// https://github.com/stryker-mutator/stryker-js/blob/v10.1.1/packages/jest-runner/src/config-loaders/custom-jest-config-loader.ts#L49-L53

const title = 'Stryker';

const enablers = ['@stryker-mutator/core'];

const config = ['?(.)stryker.{conf,config}.{js,mjs,cjs,json}'];

const resolveConfig: ResolveConfig<StrykerConfig> = (localConfig, options) => {
  const runners =
    localConfig.testRunner && localConfig.testRunner !== 'command'
      ? [`@stryker-mutator/${localConfig.testRunner}-runner`]
      : [];
  const checkers = localConfig.checkers
    ? localConfig.checkers.map(checker => `@stryker-mutator/${checker}-checker`)
    : [];
  const plugins = [...(localConfig.plugins ?? []), ...(localConfig.appendPlugins ?? [])];
  // Runners and checkers are found by the name a plugin registers, so other plugins can provide them too
  const optional = plugins.some(id => !id.startsWith('@stryker-mutator/'));

  const inputs = [...runners, ...checkers]
    .map(id => toDependency(id, { optional }))
    .concat(plugins.filter(id => !id.includes('*')).map(id => toModule(id, { dir: options.cwd })));
  if (localConfig.vitest?.configFile)
    inputs.push(toConfig('vitest', localConfig.vitest.configFile, { dir: options.cwd }));
  if (localConfig.jest?.configFile) inputs.push(toConfig('jest', localConfig.jest.configFile, { dir: options.cwd }));
  return inputs;
};

const args: Args = {
  boolean: ['allowEmpty', 'disableBail', 'dryRunOnly', 'force', 'ignoreStatic', 'incremental', 'inPlace'],
  resolveInputs: parsed => (parsed._[0] === 'run' && parsed._[1] ? [toConfig('stryker', parsed._[1])] : []),
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
  args,
};

export default plugin;
