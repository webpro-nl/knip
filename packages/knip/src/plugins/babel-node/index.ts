import type { Args } from '../../types/args.ts';
import type { Plugin } from '../../types/config.ts';
import { arrayify } from '../../util/array.ts';
import { toConfig } from '../../util/input.ts';
import type { ParsedArgs } from '../../util/parse-args.ts';
import { getDependenciesFromArgs } from '../babel/index.ts';
import { args as nodeArgs } from '../node/index.ts';

// https://babeljs.io/docs/babel-node
// https://github.com/babel/babel/blob/v8.1.5/packages/babel-node/src/program-setup.ts

const title = '@babel/node';

const enablers = ['@babel/node'];

const toConfigFile = (parsed: ParsedArgs) => arrayify(parsed['config-file']).at(-1);

// Up to Babel 7, options after the script are read too, up to `--`
const args = {
  ...nodeArgs,
  positional: parsed => nodeArgs.positional({ ...parsed, _: [...parsed._, ...(parsed['--'] ?? [])] }),
  stopEarly: false,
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
  resolveInputs: (parsed, { cwd }) => {
    const configFile = toConfigFile(parsed);
    return [...(configFile ? [toConfig('babel', configFile, { dir: cwd })] : []), ...getDependenciesFromArgs(parsed)];
  },
} satisfies Args;

const plugin: Plugin = {
  title,
  enablers,
  args,
};

export default plugin;
