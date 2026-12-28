import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

export const pnpApi = process.versions.pnp ? require('pnpapi') : null;
