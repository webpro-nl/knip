import type { Plugin, Resolve } from '../../types/config.ts';
import { type Input, toDependency, toIgnore } from '../../util/input.ts';
import type { Manifest } from '../../util/package-json.ts';

// https://github.com/unplugin/unplugin-icons

const title = 'unplugin-icons';

const enablers = ['unplugin-icons'];

export const getIconSetDependencies = (manifest: Manifest) => {
  const inputs: Input[] = [];
  for (const name of manifest.allDependencies) {
    if (name === '@iconify/json' || name.startsWith('@iconify-json/')) inputs.push(toDependency(name));
  }
  return inputs;
};

const resolve: Resolve = ({ manifest }) => [toIgnore('~icons/.*', 'unresolved'), ...getIconSetDependencies(manifest)];

const plugin: Plugin = {
  title,
  enablers,
  resolve,
};

export default plugin;
