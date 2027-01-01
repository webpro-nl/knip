import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveFromAST } from '../../types/config.ts';
import { collectPropertyValues } from '../../typescript/ast-helpers.ts';
import { toConfig, toEntry } from '../../util/input.ts';

// https://rslib.rs/guide/basic/configure-rslib
// https://github.com/web-infra-dev/rslib/blob/v1.1.3/packages/core/src/cli/commands.ts

const title = 'Rslib';

const enablers = ['@rslib/core'];

const config = ['rslib*.config.{mjs,ts,js,cjs,mts,cts}'];

const resolveFromAST: ResolveFromAST = (program, { configFileDir }) =>
  Array.from(collectPropertyValues(program, 'entry', configFileDir), id =>
    toEntry(id, { production: true, allowIncludeExports: true })
  );

// `--config` resolves from `--root`, like the entries in it
const args: Args = {
  string: ['config', 'root'],
  alias: { config: ['c'], root: ['r'] },
  resolveInputs: (parsed, { cwd }) =>
    typeof parsed.config === 'string' && !parsed.root ? [toConfig('rslib', parsed.config, { dir: cwd })] : [],
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveFromAST,
  args,
};

export default plugin;
