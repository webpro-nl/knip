import { getImportSpecifiers } from '../../compilers/scss.ts';
import { arrayify } from '../../util/array.ts';
import { type Input, toAlias, toDependency, toModule } from '../../util/input.ts';
import { join, toAbsolute } from '../../util/path.ts';
import { getSpecifiers } from '../../util/plugin.ts';
import type { AliasOptions, ViteConfig } from './types.ts';

/**
 * Sources:
 * - https://github.com/vitest-dev/vitest/blob/main/packages/vitest/src/integrations/env/index.ts
 * - https://github.com/vitest-dev/vitest/blob/main/packages/vitest/src/node/reporters/index.ts
 */

type KnownEnvironment = 'node' | 'jsdom' | 'happy-dom' | 'edge-runtime';

const environments = {
  node: null,
  jsdom: null,
  'happy-dom': null,
  'edge-runtime': null,
};

const envPackageNames: Record<Exclude<keyof typeof environments, 'node'>, string> = {
  jsdom: 'jsdom',
  'happy-dom': 'happy-dom',
  'edge-runtime': '@edge-runtime/vm',
};

const getEnvSpecifier = (env: string) => {
  if (env in envPackageNames) return envPackageNames[env as Exclude<KnownEnvironment, 'node'>];
  return `vitest-environment-${env}`;
};

export const toEnvDependency = (env: string) =>
  toDependency(getEnvSpecifier(env), env === 'nuxt' ? { optional: true } : undefined);

// See full list here:
// https://github.com/vitest-dev/vitest/blob/v3.2.4/packages/vitest/src/node/reporters/index.ts#L46-L58
// https://github.com/vitest-dev/vitest/blob/v4.1.5/packages/vitest/src/node/reporters/index.ts#L50-L64
const builtInReporters = [
  'agent',
  'basic',
  'blob',
  'default',
  'dot',
  'github-actions',
  'hanging-process',
  'html',
  'json',
  'junit',
  'minimal',
  'tap',
  'tap-flat',
  'tree',
  'verbose',
];

const addStar = (value: string) => (value.endsWith('*') ? value : join(value, '*').replace(/\/\*\*$/, '/*'));

const getAliasEntries = (aliasOptions: AliasOptions) => {
  if (!Array.isArray(aliasOptions)) return Object.entries(aliasOptions);
  const entries: [string, string][] = [];
  for (const { find, replacement } of aliasOptions) if (typeof find === 'string') entries.push([find, replacement]);
  return entries;
};

export const getAliasInputs = (aliasOptions: AliasOptions, cwd: string): Input[] => {
  const inputs: Input[] = [];
  for (const [alias, value] of getAliasEntries(aliasOptions)) {
    if (!value) continue;
    const prefixes = arrayify(value);
    if (alias.length > 1) inputs.push(toAlias(alias, prefixes, { dir: cwd }));
    inputs.push(toAlias(addStar(alias), prefixes.map(addStar), { dir: cwd }));
  }
  return inputs;
};

export const getScssAdditionalDataInputs = (config: ViteConfig, cwd: string): Input[] => {
  const scss = config.css?.preprocessorOptions?.scss;
  const additionalData = scss?.additionalData;
  if (typeof additionalData !== 'string') return [];
  const inputs: Input[] = [];
  const aliases = config.resolve?.alias ? getAliasEntries(config.resolve.alias) : [];
  for (const specifier of getImportSpecifiers(additionalData)) {
    if (specifier.startsWith('.')) {
      for (const dir of [cwd, ...(scss?.loadPaths ?? [])])
        inputs.push(toModule(specifier, { dir: toAbsolute(dir, cwd), optional: true, production: true }));
      continue;
    }
    let resolved = specifier;
    for (const [alias, value] of aliases) {
      if (specifier.startsWith(`${alias}/`)) {
        resolved = value + specifier.slice(alias.length);
        break;
      }
    }
    inputs.push(toModule(resolved, { dir: cwd, optional: true, production: true }));
  }
  return inputs;
};

export const getExternalReporters = (reporters?: ViteConfig['test']['reporters']) =>
  reporters ? getSpecifiers([reporters].flat()).filter(reporter => !builtInReporters.includes(reporter)) : [];
