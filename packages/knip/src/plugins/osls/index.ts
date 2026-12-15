import type { Plugin } from '../../types/config.ts';
import { config, resolveConfig } from '../serverless-framework/index.ts';

// https://github.com/oss-serverless/osls

const title = 'osls';

const enablers = ['osls'];

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
};

export default plugin;
