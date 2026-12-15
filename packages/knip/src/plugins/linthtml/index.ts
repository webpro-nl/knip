import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { toModule } from '../../util/input.ts';
import { toCosmiconfig } from '../../util/plugin-config.ts';
import type { LintHTMLConfig } from './types.ts';

// https://linthtml.vercel.app/

const title = 'LintHTML';

const packageJsonPath = 'linthtmlConfig';

const enablers = ['@linthtml/linthtml'];

const config = ['package.json', ...toCosmiconfig('linthtml')];

const resolveConfig: ResolveConfig<LintHTMLConfig> = config => {
  const extensions = config.extends ?? [];
  const plugins = config.plugins ?? [];
  return [extensions, plugins].flat().map(id => toModule(id));
};

const plugin: Plugin = {
  title,
  enablers,
  packageJsonPath,
  config,
  resolveConfig,
};

export default plugin;
