import MDX from '../../compilers/mdx.ts';
import type { Plugin, RegisterCompilers } from '../../types/config.ts';

// https://fumadocs.dev

const title = 'Fumadocs';

const enablers = ['fumadocs-core', 'fumadocs-mdx', 'fumadocs-ui'];

const entry = ['source.config.{js,ts,mjs}', 'content/**/*.mdx'];

const registerCompilers: RegisterCompilers = ({ registerCompiler, hasDependency }) => {
  if (hasDependency('fumadocs-mdx')) registerCompiler({ extension: '.mdx', compiler: MDX.compiler });
};

const plugin: Plugin = {
  title,
  enablers,
  entry,
  registerCompilers,
};

export default plugin;
