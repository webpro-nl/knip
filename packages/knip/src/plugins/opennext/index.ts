import type { Plugin } from '../../types/config.ts';

// https://opennext.js.org/cloudflare/get-started
// https://opennext.js.org/aws/config
// https://github.com/opennextjs/opennextjs-cloudflare/blob/%40opennextjs/cloudflare%401.21.2/packages/cloudflare/src/cli/utils/create-open-next-config.ts#L8-L24
// https://github.com/opennextjs/opennextjs-cloudflare/blob/%40opennextjs/cloudflare%401.21.2/packages/cloudflare/src/cli/commands/build.ts#L97-L100
// https://github.com/opennextjs/opennextjs-aws/blob/v4.3.1/packages/open-next/src/build.ts#L37-L40
// https://github.com/opennextjs/opennextjs-aws/blob/v4.3.1/packages/open-next/src/utils/args.ts#L53

const title = 'OpenNext';

const enablers = ['@opennextjs/cloudflare', '@opennextjs/aws'];

const entry = ['open-next.config.ts'];

const args = {
  binaries: ['opennextjs-cloudflare', 'open-next'],
  config: ['openNextConfigPath', 'config-path'],
};

const plugin: Plugin = {
  title,
  enablers,
  entry,
  args,
};

export default plugin;
