import type { IsPluginEnabled, Plugin } from '../../types/config.ts';
import { isFile } from '../../util/fs.ts';
import { hasDependency } from '../../util/plugin.ts';

// https://vercel.com/docs/project-configuration
// https://vercel.com/docs/functions/runtimes/node-js
// https://github.com/vercel/vercel/blob/84878e532142f0ac584953695658b324eb9e5b80/packages/fs-detectors/src/detect-builders.ts#L571-L592
// https://github.com/vercel/vercel/blob/84878e532142f0ac584953695658b324eb9e5b80/packages/fs-detectors/src/detect-builders.ts#L804-L812

const title = 'Vercel';

const enablers = ['@vercel/config', '@vercel/node', 'vercel'];

const isEnabled: IsPluginEnabled = ({ cwd, dependencies }) =>
  hasDependency(dependencies, enablers) || isFile(cwd, 'vercel.json');

const entry = ['vercel.{js,mjs,cjs,ts,mts}'];

// Vercel deploys each file in `api` as a function, except declaration files and paths with a `_` or `.` segment
const production = ['api/**/*.{js,mjs,ts,tsx}', '!api/**/_*', '!api/**/_*/**', '!api/**/*.d.ts'];

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  entry,
  production,
};

export default plugin;
