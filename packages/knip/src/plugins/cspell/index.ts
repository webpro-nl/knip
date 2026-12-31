import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { toConfig, toModule } from '../../util/input.ts';
import { isInternal } from '../../util/path.ts';
import type { CSpellConfig } from './types.ts';

// https://cspell.org/configuration/
// https://github.com/streetsidesoftware/cspell/blob/41e78789bedc10433f858031e267ff861c81dd1a/packages/cspell-lib/src/lib/Settings/Controller/configLoader/configLocations.ts

const title = 'CSpell';

const enablers = ['cspell'];

const config = [
  'package.json',
  '{.,}cspell.config.{js,cjs,mjs,ts,cts,mts,json,jsonc,yaml,yml,toml}',
  '{.,}cspell.{jsonc,yaml,yml}',
  '.c{s,S}pell.json',
  'c{s,S}pell.json',
  '.vscode/c{s,S}pell.json',
  '.vscode/.cspell.json',
  '.config/{.,}cspell.config.{js,cjs,mjs,ts,cts,mts,json,jsonc,yaml,yml,toml}',
  '.config/.c{s,S}pell.json',
  '.config/c{s,S}pell.json',
  '.config/{.,}cspell.jsonc',
  '.config/cspell.{yaml,yml}',
];

const resolveConfig: ResolveConfig<CSpellConfig> = config => {
  const imports = [config?.import ?? []].flat();
  const reporters = (config?.reporters ?? []).map(reporter => (Array.isArray(reporter) ? reporter[0] : reporter));
  const inputs = [...imports, ...reporters.filter(id => id !== 'default')].map(id => toModule(id));
  for (const id of imports) if (isInternal(id)) inputs.push(toConfig('cspell', id));
  return inputs;
};

const args = { config: true };

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveConfig,
  args,
};

export default plugin;
