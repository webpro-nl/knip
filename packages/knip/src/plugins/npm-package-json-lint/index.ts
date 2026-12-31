import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { toModule, toDependency } from '../../util/input.ts';
import { isInternal } from '../../util/path.ts';
import { toCosmiconfig } from '../../util/plugin-config.ts';
import type { NpmPkgJsonLintConfig } from './types.ts';

// https://npmpackagejsonlint.org/docs/

const title = 'npm-package-json-lint';

const enablers = ['npm-package-json-lint'];

const packageJsonPath = 'npmpackagejsonlint';

const config = ['package.json', ...toCosmiconfig('npmpackagejsonlint')];

const resolveConfig: ResolveConfig<NpmPkgJsonLintConfig> = (localConfig, options) => {
  if (!localConfig?.extends) return [];
  const ids = [localConfig.extends].flat().filter(id => !id.startsWith('npm-package-json-lint:'));
  return ids.map(id => {
    if (!isInternal(id)) return toDependency(id);
    return id.startsWith('./') ? toModule(id, { dir: options.cwd }) : toModule(id);
  });
};

const args: Args = {
  binaries: ['npmPkgJsonLint'],
  alias: { configFile: ['c'] },
  config: ['configFile'],
};

const plugin: Plugin = {
  title,
  enablers,
  packageJsonPath,
  config,
  resolveConfig,
  args,
};

export default plugin;
