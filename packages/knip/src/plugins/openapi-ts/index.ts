import type { Args } from '../../types/args.ts';
import type { Plugin } from '../../types/config.ts';
import { toDependency } from '../../util/input.ts';
import { toC12config } from '../../util/plugin-config.ts';

// https://heyapi.dev/openapi-ts/configuration

const title = 'openapi-ts';

const enablers = ['@hey-api/openapi-ts'];

const entry = ['package.json', ...toC12config('openapi-ts')];

const args: Args = {
  // The package name too, for `npx @hey-api/openapi-ts -f …`
  binaries: ['openapi-ts', '@hey-api/openapi-ts'],
  config: ['file'],
  string: ['client', 'plugins'],
  alias: { client: ['c'], file: ['f'], plugins: ['p'] },
  resolveInputs: parsed =>
    [parsed.client, parsed.plugins]
      .flat()
      .filter(names => typeof names === 'string')
      .flatMap(names => names.split(','))
      .map(name => toDependency(name.trim(), { optional: true })),
};

const plugin: Plugin = {
  title,
  enablers,
  entry,
  args,
};

export default plugin;
