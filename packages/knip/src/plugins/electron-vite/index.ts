import compiler from '../../compilers/html.ts';
import type { IsPluginEnabled, Plugin, RegisterCompilers, ResolveConfig } from '../../types/config.ts';
import { type Input, toEntryPath, toEntry } from '../../util/input.ts';
import { dirname, toAbsolute } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';
import { toRootAlias } from '../vite/helpers.ts';
import type { ElectronViteConfig } from './types.ts';

// https://electron-vite.org/config/

const title = 'electron-vite';

const enablers = ['electron-vite'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['electron.vite.config.{js,mjs,cjs,ts,mts,cts}'];

const defaultEntry = {
  main: 'src/main/index.{js,mjs,cjs,ts,mts,cts}',
  preload: 'src/preload/index.{js,mjs,cjs,ts,mts,cts}',
  renderer: 'src/renderer/index.html',
};

const production = Object.values(defaultEntry);

const buildEnv = { command: 'build', mode: 'production' };

const resolveConfig: ResolveConfig<ElectronViteConfig> = async (localConfig, options) => {
  const { configFileDir } = options;
  const config = typeof localConfig === 'function' ? await localConfig(buildEnv) : localConfig;

  const inputs: Input[] = [];

  for (const name of ['main', 'preload', 'renderer'] as const) {
    let section = config?.[name];
    if (typeof section === 'function') section = await section(buildEnv);

    const ids: string[] = [];
    const rolldownOptions = section?.build?.rolldownOptions ?? section?.build?.rollupOptions;
    for (const input of [rolldownOptions?.input, section?.build?.lib?.entry]) {
      if (typeof input === 'string') ids.push(input);
      else if (input) ids.push(...Object.values(input as Record<string, string>));
    }

    const patterns = ids.length > 0 ? ids : [defaultEntry[name]];
    for (const id of patterns) {
      const resolved = toAbsolute(id, configFileDir);
      inputs.push(
        ids.length > 0 ? toEntryPath(resolved, { production: true }) : toEntry(resolved, { production: true })
      );
      if (name === 'renderer' && resolved.endsWith('.html')) inputs.push(toRootAlias(dirname(resolved)));
    }
  }

  return inputs;
};

const registerCompilers: RegisterCompilers = ({ registerEntryCompiler }) =>
  registerEntryCompiler({ extension: '.html', compiler });

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  production,
  resolveConfig,
  registerCompilers,
};

export default plugin;
