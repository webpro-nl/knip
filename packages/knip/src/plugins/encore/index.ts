import type { Plugin } from '../../types/config.ts';

// https://github.com/encoredev/encore/blob/v1.58.10/tsparser/src/builder/codegen.rs#L368-L537

const title = 'Encore';

const enablers = ['encore.dev'];

const production = ['encore.gen/internal/entrypoints/combined/main.ts', 'encore.gen/internal/auth/auth.ts'];

const project = ['!encore.gen/**'];

const note = `Run \`encore gen wrappers\` before Knip so it can follow the generated imports of endpoints, subscriptions and auth handlers.`;

/** @public */
export const docs = { note };

const plugin: Plugin = {
  title,
  enablers,
  production,
  project,
};

export default plugin;
