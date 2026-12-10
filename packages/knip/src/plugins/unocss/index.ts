import type { Plugin, Resolve } from '../../types/config.ts';
import { toIgnore } from '../../util/input.ts';
import { toUnconfig } from '../../util/plugin-config.ts';

// https://unocss.dev/guide/config-file
// https://github.com/unocss/unocss/blob/main/packages/config/src/index.ts

const title = 'UnoCSS';

const enablers = ['unocss'];

const entry = [...toUnconfig('uno.config'), ...toUnconfig('unocss.config')];

const resolve: Resolve = () => [
  // `uno.css` is the unprefixed name of the `virtual:uno.css` module https://unocss.dev/integrations/vite
  toIgnore('uno.css', 'dependencies'),
  // Icon sets are referenced only by class names like `i-carbon-sun` https://unocss.dev/presets/icons
  toIgnore('@iconify-json/.*', 'dependencies'),
  toIgnore('@iconify/json', 'dependencies'),
];

const plugin: Plugin = {
  title,
  enablers,
  entry,
  resolve,
};

export default plugin;
