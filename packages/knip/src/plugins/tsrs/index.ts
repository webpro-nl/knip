import type { Plugin } from '../../types/config.ts';
import { args as typescriptArgs, config, resolveConfig } from '../typescript/index.ts';

// https://github.com/oxc-project/tsrs/blob/main/docs/USAGE.md

const title = 'tsrs';

const enablers = ['tsrs'];

const args = { ...typescriptArgs, binaries: ['tsrs'] };

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
  args,
};

export default plugin;
