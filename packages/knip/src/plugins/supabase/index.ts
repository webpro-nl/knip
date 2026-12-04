import type { IsPluginEnabled, Plugin, ResolveConfig } from '../../types/config.ts';
import { toEntry, toEntryPath } from '../../util/input.ts';
import { hasDependency } from '../../util/plugin.ts';
import type { SupabaseConfig } from './types.ts';

// https://supabase.com/docs/guides/functions

const title = 'Supabase';

const enablers = ['supabase', '@supabase/supabase-js'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['supabase/config.toml'];

const production = ['supabase/functions/[a-zA-Z]*/index.ts'];

const resolveConfig: ResolveConfig<SupabaseConfig> = (localConfig, options) => {
  const inputs = production.map(pattern => toEntry(pattern, { production: true, dir: options.cwd }));
  for (const fn of Object.values(localConfig?.functions ?? {})) {
    if (typeof fn?.entrypoint === 'string')
      inputs.push(toEntryPath(fn.entrypoint, { production: true, dir: options.configFileDir }));
  }
  return inputs;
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
