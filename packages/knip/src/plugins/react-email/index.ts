import type { Args } from '../../types/args.ts';
import type { Plugin } from '../../types/config.ts';
import { toDependency, toEntry } from '../../util/input.ts';

// https://react.email/docs/cli
// https://github.com/resend/react-email/blob/react-email%406.11.23/packages/react-email/src/cli/utils/get-emails-directory-metadata.ts

const title = 'React Email';

const enablers = ['react-email'];

const templates = '**/*.{jsx,tsx}';

const entry = [`emails/${templates}`];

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
    if (parsed.dir) inputs.push(toEntry(`${parsed.dir}/${templates}`));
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
