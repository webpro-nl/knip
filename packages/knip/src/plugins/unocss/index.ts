import type { Plugin, Resolve } from '../../types/config.ts';
import { toIgnore } from '../../util/input.ts';
import { toUnconfig } from '../../util/plugin-config.ts';
import { getIconSetDependencies } from '../unplugin-icons/index.ts';

// https://unocss.dev/guide/config-file
// https://github.com/unocss/unocss/blob/main/packages/config/src/index.ts

const title = 'UnoCSS';

const enablers = ['unocss'];

const entry = [...toUnconfig('uno.config'), ...toUnconfig('unocss.config')];

const resolve: Resolve = ({ manifest }) => [
  // `uno.css` is the unprefixed name of the `virtual:uno.css` module https://unocss.dev/integrations/vite
  toIgnore('uno.css', 'dependencies'),
  // The layer module `uno:[layer-name].css` is cut to `uno` at the colon https://unocss.dev/config/layers
  toIgnore('uno', 'dependencies'),
  // Icon sets are referenced only by class names like `i-carbon-sun` https://unocss.dev/presets/icons
  ...getIconSetDependencies(manifest),
];

const plugin: Plugin = {
  title,
  enablers,
  entry,
  resolve,
};

export default plugin;
