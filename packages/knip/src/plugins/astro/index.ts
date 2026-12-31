import { importsWithinFrontmatter } from '../../compilers/compilers.ts';
import type { Args } from '../../types/args.ts';
import type { Plugin, RegisterCompilers, Resolve } from '../../types/config.ts';
import { toConfig, toDependency } from '../../util/input.ts';
import { toRootAlias } from '../vite/helpers.ts';
import compiler from './compiler.ts';
import mdxCompiler from './compiler-mdx.ts';
import { entry, production, resolveFromAST } from './resolveFromAST.ts';

// https://docs.astro.build/en/reference/configuration-reference/

const title = 'Astro';

const enablers = ['astro'];

export const config = ['astro.config.{js,cjs,mjs,ts,mts}'];

// https://docs.astro.build/en/guides/integrations-guide/mdx/
// https://docs.astro.build/en/guides/markdown-content/#frontmatter-layout-property
const registerCompilers: RegisterCompilers = ({ registerCompiler, registerEntryCompiler, hasDependency }) => {
  if (hasDependency('astro')) registerCompiler({ extension: '.astro', compiler });
  registerEntryCompiler({ extension: '.md', compiler: text => importsWithinFrontmatter(text, ['layout']) });
  if (hasDependency('@astrojs/mdx') || hasDependency('@astrojs/starlight')) {
    registerCompiler({ extension: '.mdx', compiler: mdxCompiler });
  }
};

const resolve: Resolve = options => {
  const { manifest, isProduction, cwd, enabledPlugins } = options;
  const inputs = enabledPlugins.includes('vite') ? [] : [toRootAlias(cwd)];

  if (
    !isProduction &&
    manifest.scripts &&
    Object.values(manifest.scripts).some(script => /(?<=^|\s)astro(\s|\s.+\s)check(?=\s|$)/.test(script))
  ) {
    inputs.push(toDependency('@astrojs/check'));
  }

  return inputs;
};

const args: Args = {
  string: ['config', 'root'],
  resolveInputs: (parsed, { cwd }) =>
    parsed.config && !parsed.root ? [toConfig('astro', parsed.config, { dir: cwd })] : [],
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  entry,
  production,
  registerCompilers,
  resolveFromAST,
  resolve,
  args,
};

export default plugin;
