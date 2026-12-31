import { isDynamicPattern } from 'globster';
import type { Args } from '../../types/args.ts';
import type { ParseConfig, Plugin, RegisterCompilers, Resolve, ResolveConfig } from '../../types/config.ts';
import { type Input, toAlias, toConfig, toDependency, toEntry, toIgnore } from '../../util/input.ts';
import { dirname, isSameOrAncestor, join, toAbsolute } from '../../util/path.ts';
import { stripCode, vueAutoImportCompiler } from '../_vue/auto-import.ts';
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

const production = [
  'components/**/*.{vue,js,ts,jsx,tsx}',
  'layouts/**/*.{vue,js,mjs,ts,mts}',
  'setup/*.{js,mjs,ts,mts}',
  'styles/index.{js,ts,css}',
  '{style,styles}.{js,ts,css}',
  '{global,global-top,GlobalTop,global-bottom,GlobalBottom}.{vue,js,ts}',
  '{slide-top,SlideTop,slide-bottom,SlideBottom}.{vue,js,ts}',
  '{custom-nav-controls,CustomNavControls}.vue',
];

const config = ['slides.md'];

const getDecks = (positionals: string[]) => {
  const decks = positionals.filter(arg => arg.endsWith('.md'));
  return decks.length ? decks : config;
};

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
  alias: { theme: ['t'] },
  string: ['theme'],
  passToConfig: true,
  resolveInputs: (parsed, { cwd }) => getDecks(parsed._).map(deck => toConfig('slidev', deck, { dir: cwd })),
};

type Frontmatter = {
  theme?: string | null;
  addons?: string[];
  config?: { addons?: string[] };
  src?: string;
  disabled?: boolean;
  hide?: boolean;
};

const parseConfig: ParseConfig = async source => {
  const { parse } = await import('yaml');
  const blocks: Frontmatter[] = [];
  const markdown = source
    .replace(/^\uFEFF/, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(
      /(^|\n---[ \t]*\r?\n\s*)```ya?ml[ \t]*\r?\n([\s\S]*?)\n```/g,
      (_, before, yaml) => `${before ? '\n' : ''}---\n${yaml}\n---`
    );
  const stripped = stripCode(markdown);
  for (const match of stripped.matchAll(/^---(?!-).*\r?\n(?=[ \t]*\S)([\s\S]*?)^---[ \t]*$/gm)) {
    if (stripped.slice(0, match.index).trim() && !blocks.length) blocks.push({});
    try {
      const parsed = parse(match[1], { logLevel: 'error' });
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) blocks.push(parsed);
    } catch {}
  }
  return blocks;
};

const resolveConfig: ResolveConfig<Frontmatter[]> = (blocks, options) => {
  const { configFileDir: dir, configFilePath, configArgs, manifest } = options;
  const inputs: Input[] = [toEntry(configFilePath, { production: true })];
  const head = blocks[0];
  const theme = head?.theme === null ? 'none' : head?.theme || 'default';
  const themes = new Set<string>();
  let root = options.isResolvedConfigFile ? options.cwd : dir;
  for (const { args, cwd } of configArgs ?? []) {
    for (const deck of getDecks(args._)) {
      const file = toAbsolute(deck, cwd);
      if (file === configFilePath) themes.add(args.theme || theme);
      if (options.isResolvedConfigFile) {
        const parent = dirname(file);
        if (parent.length > root.length && isSameOrAncestor(parent, dir)) root = parent;
      }
    }
  }

  for (const { src, disabled, hide } of blocks) {
    if (typeof src !== 'string' || disabled || hide) continue;
    const base = src.startsWith('/') ? root : dir;
    const path = src.replace(/^\//, '').replace(/#.*/, '');
    if (!path) continue;
    inputs.push(
      isDynamicPattern(path) ? toEntry(path, { dir: base, production: true }) : toConfig('slidev', path, { dir: base })
    );
  }
  if (options.isResolvedConfigFile) return inputs;

  inputs.push(toAlias('@/*', join(dir, '*'), { dir }));
  const addEntries = (dir: string) => {
    for (const pattern of options.config.entry ?? entry) inputs.push(toEntry(pattern, { dir }));
    for (const pattern of production) inputs.push(toEntry(pattern, { dir, production: true }));
  };
  addEntries(dir);

  const addPackage = (type: 'theme' | 'addon', name: string) => {
    if (typeof name !== 'string' || !name || name === 'none') return;
    if (name.startsWith('.') || name.startsWith('@/') || (!name.startsWith('@') && name.includes('/'))) {
      addEntries(toAbsolute(name.replace(/^@\//, ''), dir));
      return;
    }
    const candidates = name.startsWith('@') ? [name] : [`@slidev/${type}-${name}`, `slidev-${type}-${name}`, name];
    const pkg = candidates.find(id => manifest.allDependencies.has(id));
    if (pkg) inputs.push(toDependency(pkg, { production: true }));
  };

  if (!themes.size) themes.add(theme);
  for (const name of themes) addPackage('theme', name);
  const slidev = manifest.slidev;
  const addons = slidev && typeof slidev === 'object' && 'addons' in slidev ? slidev.addons : undefined;
  for (const list of [head?.config?.addons, head?.addons, addons]) {
    if (Array.isArray(list)) for (const name of list) addPackage('addon', name);
  }
  return inputs;
};

const resolve: Resolve = ({ manifest }) => [
  // Slidev aliases these to its own packages and virtual modules
  // https://github.com/slidevjs/slidev/blob/v53.5.2/packages/slidev/node/vite/extendConfig.ts
  toIgnore('^(vue|@slidev/client)$', 'dependencies'),
  toIgnore('^(#slidev|~icons)/', 'unresolved'),
  ...getIconSetDependencies(manifest),
];

const registerCompilers: RegisterCompilers = ({ registerEntryCompiler }) => {
  registerEntryCompiler({ extension: '.md', compiler });
  registerEntryCompiler({ extension: '.vue', compiler: vueAutoImportCompiler });
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  parseConfig,
  resolveConfig,
  entry,
  production,
  args,
  resolve,
  registerCompilers,
};

export default plugin;
