import type { Plugin } from '../../types/config.ts';
import { toCosmiconfig } from '../../util/plugin-config.ts';

// https://github.com/lirantal/lockfile-lint/blob/main/packages/lockfile-lint/README.md

const title = 'lockfile-lint';

const enablers = ['lockfile-lint'];

const entry = ['package.json', ...toCosmiconfig('lockfile-lint', { additionalExtensions: ['toml'] })];

const plugin: Plugin = {
  title,
  enablers,
  entry,
};

export default plugin;
