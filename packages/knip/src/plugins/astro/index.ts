import type { Args } from '../../types/args.ts';
import type { Plugin, RegisterCompilers } from '../../types/config.ts';
import { toConfig, toDependency } from '../../util/input.ts';
import compiler from './compiler.ts';
import mdxCompiler from './compiler-mdx.ts';
import { entry, production, resolveFromAST } from './resolveFromAST.ts';

// https://docs.astro.build/en/reference/configuration-reference/

const title = 'Astro';

const enablers = ['astro'];

export const config = ['astro.config.{js,cjs,mjs,ts,mts}'];

// https://docs.astro.build/en/guides/integrations-guide/mdx/
const registerCompilers: RegisterCompilers = ({ registerCompiler, hasDependency }) => {
  if (hasDependency('astro')) registerCompiler({ extension: '.astro', compiler });
  if (hasDependency('@astrojs/mdx') || hasDependency('@astrojs/starlight')) {
    registerCompiler({ extension: '.mdx', compiler: mdxCompiler });
  }
};

const args: Args = {
  string: ['config', 'root'],
  resolveInputs: (parsed, { cwd }) => {
    const inputs = [];
    if (parsed.config && !parsed.root) inputs.push(toConfig('astro', parsed.config, { dir: cwd }));
    if (parsed._[0] === 'check') inputs.push(toDependency('@astrojs/check'));
    return inputs;
  },
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  entry,
  production,
  registerCompilers,
  resolveFromAST,
  args,
};

export default plugin;
