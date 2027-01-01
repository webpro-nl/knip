import { isDynamicPattern } from 'globster';
import MDX from '../../compilers/mdx.ts';
import type { Args } from '../../types/args.ts';
import type { Plugin, RegisterCompilers, ResolveConfig, ResolveFromAST } from '../../types/config.ts';
import { arrayify } from '../../util/array.ts';
import { type Input, toConfig, toModule, toDependency, toEntry } from '../../util/input.ts';
import { join, toAbsolute } from '../../util/path.ts';
import { getBabelInputs } from '../vite/helpers.ts';
import type { StorybookConfig } from './types.ts';

// https://storybook.js.org/docs/react/configure/overview
// https://github.com/storybookjs/storybook/blob/v10.6.5/code/core/src/shared/constants/extensions.ts
// https://github.com/storybookjs/storybook/blob/v10.6.5/code/core/src/common/utils/normalize-stories.ts

const title = 'Storybook';

const enablers = ['storybook', /^@storybook\//, '@nrwl/storybook'];

const config = [
  '.{storybook,rnstorybook}/main.{js,jsx,ts,tsx,mjs,mts,cjs,cts}',
  '.{storybook,rnstorybook}/test-runner.{js,ts,mts}',
];

const stories = ['**/*.@(mdx|stories.@(mdx|js|jsx|mjs|ts|tsx))'];

const configDirEntry = '{manager,preview}.{js,jsx,ts,tsx,mjs,mts,cjs,cts}';

const restEntry = [
  `.{storybook,rnstorybook}/${configDirEntry}`,
  '.{storybook,rnstorybook}/{index,vitest.setup}.{js,jsx,ts,tsx}',
];

const entry = [...restEntry, ...stories];

const project = ['.{storybook,rnstorybook}/**/*.{js,jsx,ts,tsx,mjs,mts,cjs,cts}'];

const resolveConfig: ResolveConfig<StorybookConfig> = async (localConfig, options) => {
  const { cwd, configFileDir } = options;
  const strs = typeof localConfig?.stories === 'function' ? await localConfig.stories(stories) : localConfig?.stories;
  const storyPatterns = strs?.flatMap(pattern => {
    if (typeof pattern !== 'string')
      return join(toAbsolute(pattern.directory, configFileDir), pattern.files ?? stories[0]);
    const path = toAbsolute(pattern, configFileDir);
    return isDynamicPattern(pattern) ? path : [path, join(path, stories[0])];
  });
  const patterns = [
    ...(options.config.entry ?? [...restEntry, join(configFileDir, configDirEntry)]),
    ...(storyPatterns && storyPatterns.length > 0 ? storyPatterns : stories),
  ];

  const addons = localConfig.addons?.map(addon => (typeof addon === 'string' ? addon : addon.name)) ?? [];
  const builder =
    localConfig?.core?.builder &&
    (typeof localConfig.core.builder === 'string' ? localConfig.core.builder : localConfig.core.builder.name);
  const builderPackages = builder
    ? builder.startsWith('webpack')
      ? [`@storybook/builder-${builder}`, `@storybook/manager-${builder}`]
      : [builder]
    : [];

  const framework = localConfig.framework;
  const frameworkName = typeof framework === 'string' ? framework : framework?.name;
  const frameworks = frameworkName ? [frameworkName] : [];

  const builderOptions =
    (typeof framework === 'object' && framework?.options?.builder) ||
    (typeof localConfig?.core?.builder === 'object' && localConfig.core.builder.options);
  const viteConfigPath = builderOptions && builderOptions.viteConfigPath;

  const configs: Input[] = viteConfigPath ? [toConfig('vite', viteConfigPath, { dir: cwd })] : [];

  const hasVitestAddon = addons.some(addon => addon === '@storybook/addon-vitest');
  const coverageDeps: Input[] = hasVitestAddon
    ? [
        toDependency('@vitest/coverage-v8', { optional: true }),
        toDependency('@vitest/coverage-istanbul', { optional: true }),
      ]
    : [];

  return [
    ...patterns.map(id => toEntry(id)),
    ...addons.map(id => toModule(id)),
    ...builderPackages.map(id => toDependency(id)),
    ...frameworks.map(id => toDependency(id)),
    ...coverageDeps,
    ...configs,
  ];
};

const args: Args = {
  string: ['config-dir'],
  alias: { 'config-dir': ['c'] },
  resolveInputs: (parsed, { cwd }) => {
    const configDir = arrayify(parsed['config-dir']).at(-1);
    return configDir ? [toConfig('storybook', join(toAbsolute(configDir, cwd), 'main'))] : [];
  },
};

const registerCompilers: RegisterCompilers = ({ registerCompiler, hasDependency }) => {
  if (hasDependency('@storybook/addon-docs') || hasDependency('@storybook/addon-essentials')) {
    registerCompiler({ extension: '.mdx', compiler: MDX.compiler });
  }
};

const resolveFromAST: ResolveFromAST = getBabelInputs;

const plugin: Plugin = {
  title,
  enablers,
  config,
  entry,
  project,
  resolveConfig,
  resolveFromAST,
  args,
  registerCompilers,
};

export default plugin;
