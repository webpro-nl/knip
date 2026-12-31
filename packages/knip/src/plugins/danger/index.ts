import type { Args } from '../../types/args.ts';
import type { Plugin } from '../../types/config.ts';
import { arrayify } from '../../util/array.ts';
import { toEntryPath } from '../../util/input.ts';

// https://danger.systems/js/guides/getting_started
// https://github.com/danger/danger-js/blob/14.2.0/source/commands/utils/sharedDangerfileArgs.ts

const title = 'Danger';

const enablers = ['danger'];

const entry = ['dangerfile.{js,cjs,mjs,ts,mts}', 'Dangerfile.{js,mjs,ts,mts}'];

const args: Args = {
  alias: { dangerfile: ['d'] },
  resolveInputs: parsed => {
    const dangerfile = arrayify(parsed.dangerfile).at(-1);
    return dangerfile ? [toEntryPath(dangerfile)] : [];
  },
};

const plugin: Plugin = {
  title,
  enablers,
  entry,
  args,
};

export default plugin;
