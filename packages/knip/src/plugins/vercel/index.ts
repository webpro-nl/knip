import type { Plugin } from '../../types/config.ts';

// https://vercel.com/docs/project-configuration
// https://vercel.com/docs/functions/runtimes/node-js
// https://github.com/vercel/vercel/blob/84878e532142f0ac584953695658b324eb9e5b80/packages/fs-detectors/src/detect-builders.ts#L571-L592
// https://github.com/vercel/vercel/blob/84878e532142f0ac584953695658b324eb9e5b80/packages/fs-detectors/src/detect-builders.ts#L804-L812

const title = 'Vercel';

const enablers = ['@vercel/config', '@vercel/node', 'vercel'];

const entry = ['vercel.{js,mjs,cjs,ts,mts}'];

// Vercel deploys each file in `api` as a function, except declaration files and paths with a `_` or `.` segment
const production = ['api/**/*.{js,mjs,ts,tsx}', '!api/**/_*', '!api/**/_*/**', '!api/**/*.d.ts'];

const plugin: Plugin = {
  title,
  enablers,
  entry,
  production,
};

export default plugin;
