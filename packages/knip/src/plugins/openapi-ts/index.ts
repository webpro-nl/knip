import type { Plugin } from '../../types/config.ts';
import { toC12config } from '../../util/plugin-config.ts';

// https://heyapi.dev/openapi-ts/configuration

const title = 'openapi-ts';

const enablers = ['@hey-api/openapi-ts'];

const entry = ['package.json', ...toC12config('openapi-ts')];

const plugin: Plugin = {
  title,
  enablers,
  entry,
};

export default plugin;
