import type { Args } from '../../types/args.ts';
import type { Plugin, RegisterCompilers, Resolve } from '../../types/config.ts';
import { type Input, toDependency, toEntry, toIgnore } from '../../util/input.ts';
import { basename, dirname, join } from '../../util/path.ts';
import { vueAutoImportCompiler } from '../_vue/auto-import.ts';
import { getIconSetDependencies } from '../unplugin-icons/index.ts';
import compiler from './compiler.ts';

// https://sli.dev/custom/directory-structure
// https://sli.dev/guide/theme-addon
// https://github.com/slidevjs/slidev/blob/v53.5.2/packages/slidev/node/options.ts
// https://github.com/slidevjs/slidev/blob/v53.5.2/packages/slidev/node/cli.ts
// https://github.com/slidevjs/slidev/tree/v53.5.2/packages/slidev/node/virtual

const title = 'Slidev';

const enablers = ['@slidev/cli'];

const entry = ['vite.config.{js,mjs,ts,mts}', '{uno,unocss}.config.ts'];

const conventions = [
  'pages/*.md',
  'components/**/*.{vue,js,ts,jsx,tsx}',
  'layouts/**/*.{vue,js,mjs,ts,mts}',
  'setup/*.{js,mjs,ts,mts}',
  'styles/index.{js,ts,css}',
  '{style,styles}.{js,ts,css}',
  '{global,global-top,GlobalTop,global-bottom,GlobalBottom}.{vue,js,ts}',
  '{slide-top,SlideTop,slide-bottom,SlideBottom}.{vue,js,ts}',
  '{custom-nav-controls,CustomNavControls}.vue',
];

const production = ['slides.md', ...conventions];

const args: Args = {
  boolean: [
    'c',
    'd',
    'f',
    'o',
    'dark',
    'download',
    'force',
    'index',
    'inspect',
    'omit-background',
    'open',
    'per-slide',
    'serve',
    'tagged',
    'tunnel',
    'with-clicks',
    'with-toc',
    'without-notes',
  ],
  resolveInputs: (parsed, { cwd }) => {
    const inputs: Input[] = [];
    for (const deck of parsed._) {
      if (!deck.endsWith('.md')) continue;
      const dir = join(cwd, dirname(deck));
      for (const pattern of entry) inputs.push(toEntry(pattern, { dir }));
      for (const pattern of [basename(deck), ...conventions]) inputs.push(toEntry(pattern, { dir, production: true }));
    }
    return inputs;
  },
};

const themeOrAddon = /^(@slidev\/|(@[^/]+\/)?slidev-)(theme|addon)-/;

const resolve: Resolve = ({ manifest }) => {
  const inputs: Input[] = [
    // Slidev aliases these to its own packages and virtual modules
    // https://github.com/slidevjs/slidev/blob/v53.5.2/packages/slidev/node/vite/extendConfig.ts
    toIgnore('^(vue|@slidev/client)$', 'dependencies'),
    toIgnore('^(#slidev|~icons)/', 'unresolved'),
    ...getIconSetDependencies(manifest),
  ];
  // Themes and addons are referenced by name in the frontmatter of the slides
  for (const name of manifest.allDependencies) {
    if (themeOrAddon.test(name)) inputs.push(toDependency(name, { production: true }));
  }
  return inputs;
};

const registerCompilers: RegisterCompilers = ({ registerEntryCompiler }) => {
  registerEntryCompiler({ extension: '.md', compiler });
  registerEntryCompiler({ extension: '.vue', compiler: vueAutoImportCompiler });
};

const plugin: Plugin = {
  title,
  enablers,
  entry,
  production,
  args,
  resolve,
  registerCompilers,
};

export default plugin;
