import type { Plugin, Resolve } from '../../types/config.ts';
import { toDependency } from '../../util/input.ts';

// https://github.com/delucis/astro-og-canvas

const title = 'astro-og-canvas';

const enablers = ['astro-og-canvas'];

const resolve: Resolve = async () => {
  return [toDependency('canvaskit-wasm', { production: true, optional: true })];
};

const plugin: Plugin = {
  title,
  enablers,
  resolve,
};

export default plugin;
