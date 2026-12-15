import type { Args } from '../../types/args.ts';
import type { Plugin } from '../../types/config.ts';
import { toDependency, toEntry } from '../../util/input.ts';

// https://react.email/docs/cli

const title = 'React Email';

const enablers = ['react-email'];

const entry = ['emails/**/*.tsx'];

const previewCommands = new Set(['build', 'dev', 'start']);

const args: Args = {
  binaries: ['email'],
  alias: { dir: ['d'] },
  resolveInputs: (parsed, { manifest }) => {
    const inputs = [];
    if (previewCommands.has(parsed._[0])) {
      const dep = (manifest.getMajor('react-email') ?? 6) >= 6 ? '@react-email/ui' : '@react-email/preview-server';
      inputs.push(toDependency(dep));
    }
    if (parsed.dir) inputs.push(toEntry(`${parsed.dir}/**/*.tsx`));
    return inputs;
  },
};

const plugin: Plugin = {
  title,
  enablers,
  entry,
  args,
};

export default plugin;
