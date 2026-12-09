import { DEFAULT_EXTENSIONS } from '../../constants.ts';
import type { IsPluginEnabled, Plugin, ResolveConfig } from '../../types/config.ts';
import { isDirectory } from '../../util/fs.ts';
import { toDependency, toEntry } from '../../util/input.ts';
import { getJiti } from '../../util/jiti.ts';
import { getPackageNameFromFilePath } from '../../util/modules.ts';
import { isInNodeModules, join } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';
import { DummyEleventyConfig, defaultEleventyConfig } from './helpers.ts';
import type { EleventyConfig, EleventyConfigOrFn } from './types.ts';

// https://www.11ty.dev/docs/
// https://github.com/11ty/eleventy/blob/v3.1.7/src/Data/TemplateData.js#L544-L560

const title = 'Eleventy';

const enablers = ['@11ty/eleventy'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['.eleventy.js', 'eleventy.config.{js,cjs,mjs}'];

const production = ['posts/**/*.11tydata.{js,cjs,mjs}', '_data/**/*.{js,cjs,mjs}'];

// Eleventy v3 also reads directories from a named `config` export
const getExportedConfig = async (localConfig: EleventyConfigOrFn, configFilePath: string) => {
  if (typeof localConfig === 'function' && 'config' in localConfig) return localConfig.config as EleventyConfig;
  try {
    const mod: { config?: EleventyConfig } = await getJiti().import(configFilePath);
    return mod?.config;
  } catch {
    return undefined;
  }
};

const resolveConfig: ResolveConfig<EleventyConfigOrFn> = async (localConfig, options) => {
  const { configFileDir, configFilePath } = options;

  const dummyUserConfig = new DummyEleventyConfig();

  const exportedConfig =
    typeof localConfig === 'function' ? await getExportedConfig(localConfig, configFilePath) : undefined;

  if (typeof localConfig === 'function') localConfig = (await localConfig(dummyUserConfig)) as EleventyConfig;

  // Same precedence as Eleventy: `config` export, then `set*Directory` calls, then the returned `dir`
  const dir = { ...exportedConfig?.dir, ...dummyUserConfig.directoryAssignments, ...localConfig?.dir };

  const inputDir = dir.input || defaultEleventyConfig.dir.input;
  const dataDir = dir.data || defaultEleventyConfig.dir.data;
  const templateFormats =
    localConfig?.templateFormats || exportedConfig?.templateFormats || defaultEleventyConfig.templateFormats;

  const exts = Array.from(DEFAULT_EXTENSIONS, extname => extname.slice(1)).join(',');
  const copiedEntries = new Set<string>();
  const copiedPackages = new Set<string>();

  for (const path of Object.keys(dummyUserConfig.passthroughCopies)) {
    const isDir = !path.includes('*') && isDirectory(configFileDir, path);
    if (isDir) {
      copiedEntries.add(join(path, `**/*.{${exts}}`));
    } else if (!isInNodeModules(path)) {
      copiedEntries.add(path);
    }
  }

  for (const path of Object.keys(dummyUserConfig.passthroughCopies)) {
    if (isInNodeModules(path)) copiedPackages.add(path);
  }

  return Array.from(copiedPackages)
    .map(id => toDependency(getPackageNameFromFilePath(id)))
    .concat(
      [
        join(inputDir, dataDir, '**/*.{js,cjs,mjs}'),
        join(inputDir, `**/*.{${typeof templateFormats === 'string' ? templateFormats : templateFormats.join(',')}}`),
        join(inputDir, '**/*.11tydata.{js,cjs,mjs}'),
        ...copiedEntries,
      ].map(id => toEntry(id, { production: true }))
    );
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  production,
  resolveConfig,
};

export default plugin;
