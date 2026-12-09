import type { Plugin, RegisterVisitors } from '../../types/config.ts';
import { createNanoSpawnVisitor } from './visitors/nano-spawn.ts';

// https://github.com/sindresorhus/nano-spawn

const title = 'nano-spawn';

const enablers = ['nano-spawn'];

const registerVisitors: RegisterVisitors = ({ ctx, registerVisitor }) => {
  registerVisitor(createNanoSpawnVisitor(ctx));
};

const plugin: Plugin = {
  title,
  enablers,
  registerVisitors,
};

export default plugin;
