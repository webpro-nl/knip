import type { Plugin } from '../../types/config.ts';
import { toUnconfig } from '../../util/plugin-config.ts';

// https://github.com/antfu/node-modules-inspector

const title = 'node-modules-inspector';

const enablers = ['node-modules-inspector'];

const config: string[] = [...toUnconfig('node-modules-inspector.config')];

const args = {
  config: true,
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  args,
};

export default plugin;
