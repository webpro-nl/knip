import type { Args } from '../../types/args.ts';
import type { Plugin } from '../../types/config.ts';
import { toC12config } from '../../util/plugin-config.ts';

// https://github.com/antfu-collective/bumpp#bumpp
// https://github.com/antfu-collective/bumpp/blob/v12.3.0/src/cli/parse-args.ts

const title = 'bumpp';

const enablers = ['bumpp'];

const entry = ['package.json', ...toC12config('bump')];

const args: Args = {
  alias: { execute: ['x'] },
  fromArgs: ['execute'],
};

const plugin: Plugin = {
  title,
  enablers,
  entry,
  args,
};

export default plugin;
