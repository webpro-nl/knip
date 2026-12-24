import type { Plugin } from '../../types/config.ts';
import { config, resolveConfig } from '../serverless-framework/index.ts';

// https://github.com/oss-serverless/osls

const title = 'osls';

const enablers = ['osls'];

const args = { config: true };

const plugin: Plugin = {
  title,
  enablers,
  config,
  args,
  resolveConfig,
};

export default plugin;
