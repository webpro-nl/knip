import { registerHtmlEntryCompiler } from '../../compilers/html.ts';
import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { type Input, toEntryPath, toEntry } from '../../util/input.ts';
import { dirname, toAbsolute } from '../../util/path.ts';
import { toRootAlias } from '../vite/helpers.ts';
import type { ElectronViteConfig } from './types.ts';

// https://electron-vite.org/config/
// https://github.com/alex8088/electron-vite/blob/v6.0.0/src/cli.ts
// https://github.com/alex8088/electron-vite/blob/v6.0.0/src/plugins/electron.ts

const title = 'electron-vite';

const enablers = ['electron-vite'];

const config = ['electron.vite.config.{js,mjs,cjs,ts,mts,cts}'];

const defaultEntry = {
  main: 'src/main/{index,main}.{js,mjs,cjs,ts,mts,cts}',
  preload: 'src/preload/{index,preload}.{js,mjs,cjs,ts,mts,cts}',
  renderer: 'src/renderer/index.html',
};

const production = Object.values(defaultEntry);

const buildEnv = { command: 'build', mode: 'production' };

const resolveConfig: ResolveConfig<ElectronViteConfig> = async (localConfig, options) => {
  const { cwd } = options;
  const config = typeof localConfig === 'function' ? await localConfig(buildEnv) : localConfig;

  const inputs: Input[] = [];

  for (const name of ['main', 'preload', 'renderer'] as const) {
    let section = config?.[name];
    if (!section) continue;
    if (typeof section === 'function') section = await section(buildEnv);

    const ids: string[] = [];
    const rolldownOptions = section?.build?.rolldownOptions ?? section?.build?.rollupOptions;
    for (const input of [rolldownOptions?.input, section?.build?.lib?.entry]) {
      if (typeof input === 'string') ids.push(input);
      else if (input) ids.push(...Object.values(input as Record<string, string>));
    }

    const patterns = ids.length > 0 ? ids : [defaultEntry[name]];
    for (const id of patterns) {
      const resolved = toAbsolute(id, cwd);
      inputs.push(
        ids.length > 0 ? toEntryPath(resolved, { production: true }) : toEntry(resolved, { production: true })
      );
      if (name === 'renderer' && resolved.endsWith('.html')) inputs.push(toRootAlias(dirname(resolved)));
    }
  }

  return inputs;
};

const args: Args = {
  config: true,
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  production,
  resolveConfig,
  args,
  registerCompilers: registerHtmlEntryCompiler,
};

export default plugin;
