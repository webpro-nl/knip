import type { IsPluginEnabled, Plugin, Resolve, ResolveConfig } from '../../types/config.ts';
import type { Input } from '../../util/input.ts';
import { toModule, toDependency, toIgnore, toEntry, toEntryPath } from '../../util/input.ts';
import { isInternal, join, toAbsolute } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';
import type { NitroConfig } from './types.ts';

const title = 'Nitro';

const enablers = ['nitropack', 'nitro'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['nitro.config.{js,cjs,mjs,ts,cts,mts}'];

const production = [
  'server.{js,mjs,ts}',
  'api/**/*.ts',
  'routes/**/*.ts',
  'middleware/**/*.ts',
  'plugins/**/*.ts',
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
  const srcDir = localConfig.srcDir ?? '.';
  const rootDir = options.configFileDir;
  const srcDirPath = toAbsolute(srcDir, rootDir);

  const toHandlerPath = (id: string) => {
    if (id.startsWith('~~/') || id.startsWith('@@/')) return join(rootDir, id.slice(3));
    if (id.startsWith('~/') || id.startsWith('@/')) return join(srcDirPath, id.slice(2));
    if (isInternal(id)) return toAbsolute(id, srcDirPath);
  };

  const handlers = [
    localConfig.errorHandler,
    ...(localConfig.handlers?.map(handler => handler.handler) ?? []),
    ...(localConfig.plugins ?? []),
  ];

  const handlerEntries = handlers.reduce<Input[]>((acc, id) => {
    const path = id && toHandlerPath(id);
    if (path) acc.push(toEntryPath(path, { production: true }));
    return acc;
  }, []);

  const patterns = [
    toEntry('.nitro/types/*.d.ts', { production: true }),
    ...[
      typeof localConfig.serverEntry === 'string' ? localConfig.serverEntry : 'server.{js,mjs,ts}',
      join(typeof localConfig.apiDir === 'string' ? localConfig.apiDir : 'api', '**/*.ts'),
      join(typeof localConfig.routesDir === 'string' ? localConfig.routesDir : 'routes', '**/*.ts'),
      'middleware/**/*.ts',
      'plugins/**/*.ts',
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
  isEnabled,
  config,
  production,
  setup,
  resolve,
  resolveConfig,
};

export default plugin;
