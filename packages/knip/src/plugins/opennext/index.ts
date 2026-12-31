import type { Args } from '../../types/args.ts';
import type { Plugin } from '../../types/config.ts';
import { toEntryPath } from '../../util/input.ts';

// https://opennext.js.org/cloudflare/get-started
// https://opennext.js.org/aws/config
// https://github.com/opennextjs/opennextjs-cloudflare/blob/%40opennextjs/cloudflare%401.21.2/packages/cloudflare/src/cli/utils/create-open-next-config.ts#L8-L24
// https://github.com/opennextjs/opennextjs-cloudflare/blob/%40opennextjs/cloudflare%401.21.2/packages/cloudflare/src/cli/commands/build.ts#L97-L100
// https://github.com/opennextjs/opennextjs-aws/blob/v4.3.1/packages/open-next/src/build.ts#L37-L40
// https://github.com/opennextjs/opennextjs-aws/blob/v4.3.1/packages/open-next/src/utils/args.ts#L53
// https://github.com/opennextjs/opennextjs-aws/blob/v4.3.1/packages/open-next/src/core/createGenericHandler.ts

const title = 'OpenNext';

const enablers = ['@opennextjs/cloudflare', '@opennextjs/aws'];

const production = ['open-next.config.ts'];

const args: Args = {
  binaries: ['opennextjs-cloudflare', 'open-next'],
  resolveInputs: parsed => {
    const configPath = parsed.openNextConfigPath ?? parsed['config-path'];
    return configPath ? [toEntryPath(configPath, { production: true })] : [];
  },
};

const plugin: Plugin = {
  title,
  enablers,
  production,
  args,
};

export default plugin;
