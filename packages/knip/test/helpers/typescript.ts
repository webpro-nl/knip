import { createRequire } from 'node:module';

const { version } = createRequire(import.meta.url)('typescript/package.json');

export const skipClassMembers =
  (Number.parseFloat(version) < 7.1 && 'requires typescript v7.1 or later') ||
  (!!process.versions.bun && 'not supported in Bun');
