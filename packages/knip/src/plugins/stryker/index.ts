import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { type Input, toConfig, toModule, toDependency } from '../../util/input.ts';
import type { StrykerConfig } from './types.ts';

// https://stryker-mutator.io/docs/stryker-js/config-file/
// https://github.com/stryker-mutator/stryker-js/blob/v10.1.1/packages/core/src/di/plugin-creator.ts#L45-L66
// https://github.com/stryker-mutator/stryker-js/blob/v10.1.1/packages/core/src/di/plugin-loader.ts#L104-L127
// https://github.com/stryker-mutator/stryker-js/blob/v10.1.1/packages/vitest-runner/src/vitest-test-runner.ts#L207-L208
// https://github.com/stryker-mutator/stryker-js/blob/v10.1.1/packages/jest-runner/src/config-loaders/custom-jest-config-loader.ts#L49-L53

const title = 'Stryker';

const enablers = ['@stryker-mutator/core'];

const config = ['?(.)stryker.{conf,config}.{js,mjs,cjs,json}'];

// Other names are registered by third-party plugins
const officialRunners = new Set(['cucumber', 'jasmine', 'jest', 'karma', 'mocha', 'tap', 'vitest']);
const officialCheckers = new Set(['typescript']);

const resolveConfig: ResolveConfig<StrykerConfig> = (localConfig, options) => {
  const inputs: Input[] = [];
  const { testRunner, checkers = [] } = localConfig;
  if (testRunner && testRunner !== 'command')
    inputs.push(toDependency(`@stryker-mutator/${testRunner}-runner`, { optional: !officialRunners.has(testRunner) }));
  for (const checker of checkers)
    inputs.push(toDependency(`@stryker-mutator/${checker}-checker`, { optional: !officialCheckers.has(checker) }));
  for (const id of [...(localConfig.plugins ?? []), ...(localConfig.appendPlugins ?? [])])
    if (!id.includes('*')) inputs.push(toModule(id, { dir: options.cwd }));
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
