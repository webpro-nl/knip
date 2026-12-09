import type { Plugin, Resolve } from '../../types/config.ts';
import { toIgnore } from '../../util/input.ts';

// https://github.com/unplugin/unplugin-icons

const title = 'unplugin-icons';

const enablers = ['unplugin-icons'];

const resolve: Resolve = () => [
  toIgnore('~icons/.*', 'unresolved'),
  toIgnore('@iconify-json/.*', 'dependencies'),
  toIgnore('@iconify/json', 'dependencies'),
];

const plugin: Plugin = {
  title,
  enablers,
  resolve,
};

export default plugin;
