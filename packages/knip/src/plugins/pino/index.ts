import type { Plugin, RegisterVisitors } from '../../types/config.ts';
import { createPinoTransportVisitor } from './visitors/transportCall.ts';

// https://getpino.io/#/docs/transports

const title = 'pino';

const enablers = ['pino'];

const registerVisitors: RegisterVisitors = ({ ctx, registerVisitor }) => {
  registerVisitor(createPinoTransportVisitor(ctx));
};

const plugin: Plugin = {
  title,
  enablers,
  registerVisitors,
};

export default plugin;
