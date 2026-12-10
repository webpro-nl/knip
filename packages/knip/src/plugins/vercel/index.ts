import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { toEntry } from '../../util/input.ts';

// https://vercel.com/docs/project-configuration
// https://vercel.com/docs/functions/runtimes/node-js
// https://github.com/vercel/vercel/blob/84878e532142f0ac584953695658b324eb9e5b80/packages/fs-detectors/src/detect-builders.ts#L249-L263
// https://github.com/vercel/vercel/blob/84878e532142f0ac584953695658b324eb9e5b80/packages/fs-detectors/src/detect-builders.ts#L571-L594
// https://github.com/vercel/vercel/blob/84878e532142f0ac584953695658b324eb9e5b80/packages/fs-detectors/src/detect-builders.ts#L804-L812
// https://github.com/vercel/vercel/blob/155eacfa16840e68ae54bc50ee72fc8e16733857/internals/cli-builder-integration/src/do-build.ts#L663-L670

const title = 'Vercel';

const enablers = ['@vercel/config', '@vercel/node', 'vercel'];

const config = ['vercel.json', 'vercel.toml'];

const entry = ['vercel.{js,mjs,cjs,ts,mts}'];

// Vercel deploys each file in `api` as a function, except declaration files and paths with a `_` or `.` segment
const production = ['api/**/*.{js,mjs,ts,tsx}', '!api/**/{_,.}*', '!api/**/{_,.}*/**', '!api/**/*.d.ts'];

// The framework presets with `ignoreRuntimes: ['@vercel/node']` in @vercel/frameworks@3.35.1
const frameworksWithoutApi = new Set(['bun', 'node', 'react-router', 'redwoodjs', 'remix', 'storybook']);

// With a non-empty `builds`, Vercel doesn't detect the functions in `api` and deploys only what `builds` lists
const resolveConfig: ResolveConfig<{ builds?: unknown[]; framework?: string | null }> = localConfig =>
  localConfig.builds?.length || frameworksWithoutApi.has(localConfig.framework ?? '')
    ? []
    : production.map(id => toEntry(id, { production: true }));

const plugin: Plugin = {
  title,
  enablers,
  config,
  entry,
  production,
  resolveConfig,
};

export default plugin;
