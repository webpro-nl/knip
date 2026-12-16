import type { Plugin } from '../../types/config.ts';
import { production, resolveFromAST } from './resolveFromAST.ts';

// https://nextjs.org/docs/pages/building-your-application/configuring/mdx

const title = 'Next.js MDX';

const enablers = ['@next/mdx'];

const config = ['next.config.{js,ts,cjs,mjs,mts}'];

const plugin: Plugin = {
  title,
  enablers,
  config,
  production,
  resolveFromAST,
};

export default plugin;
