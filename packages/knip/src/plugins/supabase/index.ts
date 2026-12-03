import type { IsPluginEnabled, Plugin } from '../../types/config.ts';
import { hasDependency } from '../../util/plugin.ts';

// https://supabase.com/docs/guides/functions

const title = 'Supabase';

const enablers = ['supabase', '@supabase/supabase-js'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const entry = ['supabase/functions/*/index.ts'];

const production = ['supabase/functions/*/index.ts'];

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  entry,
  production,
};

export default plugin;