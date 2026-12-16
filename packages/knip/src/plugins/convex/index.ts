import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { toEntry } from '../../util/input.ts';
import { join } from '../../util/path.ts';
import type { ConvexConfig } from './types.ts';

// https://docs.convex.dev/home

const title = 'Convex';

const enablers = ['convex'];

const config = ['convex.json'];

const production = ['convex/**/*.@(js|ts)'];

const resolveConfig: ResolveConfig<ConvexConfig> = localConfig => {
  const functionsDir = typeof localConfig.functions === 'string' ? localConfig.functions : 'convex';
  return [toEntry(join(functionsDir, '**/*.@(js|ts)'), { production: true })];
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  production,
  resolveConfig,
};

export default plugin;
