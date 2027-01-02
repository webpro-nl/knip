import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { toEntry, toEntryPath } from '../../util/input.ts';

// https://github.com/generaltranslation/paraglide-js/blob/1ad1024a19b7672c69f1e1716f98b7e948e5fc74/docs/configuration.md
// https://github.com/generaltranslation/inlang/blob/9b01cda889289f9c194f77fce06e896ae648a4b8/packages/sdk/src/project/directoryPlugins.ts#L46-L50

const title = 'Paraglide JS';

const enablers = ['@inlang/paraglide-js'];

const config = ['project.inlang/settings.json'];

const entry = ['project.inlang/paraglide.config.{js,mjs,ts,cjs}'];

const resolveConfig: ResolveConfig<{ modules?: string[] }> = (settings, { cwd }) => {
  const inputs = entry.map(id => toEntry(id));

  for (const id of settings.modules ?? []) {
    if (!id.startsWith('http')) inputs.push(toEntryPath(id, { dir: cwd }));
  }

  return inputs;
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  entry,
  resolveConfig,
};

export default plugin;
