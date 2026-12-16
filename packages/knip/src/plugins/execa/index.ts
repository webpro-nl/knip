import type { Plugin, RegisterVisitors } from '../../types/config.ts';
import { createExecaVisitor } from './visitors/execa.ts';

// https://github.com/sindresorhus/execa

const title = 'execa';

const enablers = ['execa'];

const registerVisitors: RegisterVisitors = ({ ctx, registerVisitor }) => {
  registerVisitor(createExecaVisitor(ctx));
};

const plugin: Plugin = {
  title,
  enablers,
  registerVisitors,
};

export default plugin;
