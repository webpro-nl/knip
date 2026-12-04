import type { Args } from '../../types/args.ts';
import type { IsPluginEnabled, Plugin, ResolveConfig } from '../../types/config.ts';
import { type Input, toEntry, toEntryPath } from '../../util/input.ts';
import { join, toAbsolute, toPosix } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';
import type { WranglerConfig } from './types.ts';

// https://developers.cloudflare.com/workers/wrangler/configuration/
// https://developers.cloudflare.com/workers/wrangler/custom-builds/
// https://developers.cloudflare.com/pages/functions/routing/
// https://github.com/cloudflare/workers-sdk/blob/41bacf7ce166b2151c858e06289d1711e41e4ff9/packages/wrangler/src/deployment-bundle/run-custom-build.ts

const title = 'Wrangler';

const enablers = ['wrangler'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['wrangler.{json,jsonc,toml}'];

const production = ['functions/**/*.{js,jsx,mjs,ts,tsx}'];

const pagesCommands = new Set(['dev', 'deploy', 'publish']);

const toPagesWorkerEntry = (dir: string, baseDir: string) =>
  toEntry(join(toPosix(dir), '_worker.js{,/index.js}'), { production: true, dir: baseDir });

const resolveConfig: ResolveConfig<WranglerConfig> = async (config, options) => {
  const inputs: Input[] = (config.main ? [config.main] : []).map(id => toEntryPath(id, { production: true }));
  if (!config.main) {
    for (const pattern of production) inputs.push(toEntry(pattern, { production: true, dir: options.configFileDir }));
  }
  if (typeof config.pages_build_output_dir === 'string' && config.pages_build_output_dir) {
    inputs.push(toPagesWorkerEntry(config.pages_build_output_dir, options.configFileDir));
  }
  const build = config.build;
  if (build?.command) {
    const cwd = build.cwd ? toAbsolute(build.cwd, options.cwd) : options.cwd;
    for (const input of options.getInputsFromScripts(build.command, { optionalBinaries: true, cwd }))
      inputs.push({ ...input, dir: input.dir ?? cwd });
  }
  return inputs;
};

const args: Args = {
  config: true,
  string: ['cwd'],
  boolean: ['commit-dirty'],
  resolveInputs: (parsed, { cwd }) => {
    const inputs: Input[] = [];
    if (parsed._[0] !== 'pages' || !pagesCommands.has(parsed._[1])) return inputs;
    const baseDir = typeof parsed.cwd === 'string' && parsed.cwd ? toAbsolute(parsed.cwd, cwd) : cwd;
    if (baseDir !== cwd) {
      for (const pattern of production) inputs.push(toEntry(pattern, { production: true, dir: baseDir }));
    }
    const dir = parsed._[2];
    if (typeof dir === 'string' && dir) inputs.push(toPagesWorkerEntry(dir, baseDir));
    return inputs;
  },
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  production,
  resolveConfig,
  args,
};

export default plugin;
