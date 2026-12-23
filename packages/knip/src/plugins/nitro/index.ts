import type { Plugin, Resolve, ResolveConfig } from '../../types/config.ts';
import { arrayify } from '../../util/array.ts';
import type { Input } from '../../util/input.ts';
import { toModule, toDependency, toIgnore, toEntry, toEntryPath } from '../../util/input.ts';
import { isInternal, join, toAbsolute } from '../../util/path.ts';
import { resolveAlias } from '../nuxt/index.ts';
import type { NitroConfig } from './types.ts';

// https://nitro.build/config
// https://github.com/nitrojs/nitro/blob/v3.0.261221-rc/src/config/resolvers/paths.ts
// https://github.com/nitrojs/nitro/blob/v3.0.261221-rc/src/scan.ts

const title = 'Nitro';

const enablers = ['nitropack', 'nitro'];

const config = ['nitro.config.{js,cjs,mjs,ts,cts,mts}'];

const production = [
  'server.{js,mjs,ts}',
  'api/**/*.ts',
  'routes/**/*.ts',
  'middleware/**/*.ts',
  'plugins/**/*.ts',
  'tasks/**/*.ts',
  '.nitro/types/*.d.ts',
];

const setup = async () => {
  if (globalThis && !('defineNitroConfig' in globalThis)) {
    Object.defineProperty(globalThis, 'defineNitroConfig', {
      value: (id: any) => id,
      writable: true,
      configurable: true,
    });
  }
};

const resolve: Resolve = () => [toIgnore('^#nitro-internal-', 'unresolved')];

const resolveConfig: ResolveConfig<NitroConfig> = async (localConfig, options) => {
  // Nitro 3 renamed `srcDir` to `serverDir`
  const serverDir = localConfig.serverDir === true ? 'server' : localConfig.serverDir;
  const srcDir = serverDir || (localConfig.srcDir ?? '.');
  const rootDir = options.configFileDir;
  const srcDirPath = toAbsolute(srcDir, rootDir);

  const toFileEntry = (id: string, dir: string) =>
    toEntryPath(resolveAlias(id, srcDirPath, rootDir), { dir, production: true });

  const handlerEntries: Input[] = [];
  for (const id of arrayify(localConfig.errorHandler)) handlerEntries.push(toFileEntry(id, rootDir));
  for (const id of arrayify(localConfig.handlers?.map(handler => handler.handler)))
    handlerEntries.push(toFileEntry(id, rootDir));
  // Nitro 2 resolves plugins from `srcDir`, Nitro 3 from the root directory
  for (const id of arrayify(localConfig.plugins))
    handlerEntries.push(toFileEntry(id, srcDirPath), toFileEntry(id, rootDir));

  const serverEntry = typeof localConfig.serverEntry === 'string' ? localConfig.serverEntry : 'server.{js,mjs,ts}';

  const patterns = [
    toEntry('.nitro/types/*.d.ts', { production: true }),
    toEntry(toAbsolute(serverEntry, rootDir), { production: true }),
    ...[
      serverEntry,
      join(typeof localConfig.apiDir === 'string' ? localConfig.apiDir : 'api', '**/*.ts'),
      join(typeof localConfig.routesDir === 'string' ? localConfig.routesDir : 'routes', '**/*.ts'),
      'middleware/**/*.ts',
      'plugins/**/*.ts',
      'tasks/**/*.ts',
    ].map(pattern => toEntry(join(srcDir, pattern), { production: true })),
  ];

  const deps =
    localConfig.modules?.reduce<Input[]>((acc, mod) => {
      const id = Array.isArray(mod) ? mod[0] : mod;
      if (typeof id === 'string') acc.push(isInternal(id) ? toModule(id) : toDependency(id));
      return acc;
    }, []) ?? [];

  return [...deps, ...patterns, ...handlerEntries];
};

const note = `Knip works best with [manual imports](https://nitro.build/guide/utils#manual-imports).
Nitro allows you to disable auto-imports by setting \`imports: false\` in your Nitro config.`;

/** @public */
export const docs = { note };

const plugin: Plugin = {
  title,
  enablers,
  config,
  production,
  setup,
  resolve,
  resolveConfig,
};

export default plugin;
