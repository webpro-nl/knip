import type { Args } from '../../types/args.ts';
import type { Plugin } from '../../types/config.ts';
import { toConfig } from '../../util/input.ts';
import { getDependenciesFromArgs } from '../babel/index.ts';
import { args as nodeArgs } from '../node/index.ts';

// https://babeljs.io/docs/babel-node
// https://github.com/babel/babel/blob/v8.1.5/packages/babel-node/src/program-setup.ts

const title = '@babel/node';

const enablers = ['@babel/node'];

const args = {
  ...nodeArgs,
  string: [
    ...nodeArgs.string,
    'config-file',
    'env-name',
    'extensions',
    'ignore',
    'only',
    'plugins',
    'presets',
    'root-mode',
  ],
  alias: { ...nodeArgs.alias, extensions: ['x'], ignore: ['i'], only: ['o'], plugins: ['w'], presets: ['b'] },
  resolveInputs: (parsed, { cwd }) => [
    ...(parsed['config-file'] ? [toConfig('babel', parsed['config-file'], { dir: cwd })] : []),
    ...getDependenciesFromArgs(parsed),
  ],
} satisfies Args;

const plugin: Plugin = {
  title,
  enablers,
  args,
};

export default plugin;
