import { DEFAULT_EXTENSIONS } from '../../constants.ts';
import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { toEntry, toEntryPath } from '../../util/input.ts';
import { extname, toAbsolute } from '../../util/path.ts';
import type { WranglerConfig } from './types.ts';

// https://developers.cloudflare.com/workers/wrangler/configuration/
// https://developers.cloudflare.com/workers/wrangler/commands/workers/
// https://developers.cloudflare.com/workers/wrangler/custom-builds/
// https://developers.cloudflare.com/pages/functions/routing/
// https://github.com/cloudflare/workers-sdk/blob/41bacf7ce166b2151c858e06289d1711e41e4ff9/packages/wrangler/src/deployment-bundle/run-custom-build.ts
// https://github.com/cloudflare/workers-sdk/blob/f6b0459f8873115869248c14c3f6e3ddee627322/packages/wrangler/src/dev/args.ts
// https://github.com/cloudflare/workers-sdk/blob/f6b0459f8873115869248c14c3f6e3ddee627322/packages/wrangler/src/deployment-bundle/deploy-args.ts

const title = 'Wrangler';

const enablers = ['wrangler'];

const config = ['wrangler.{json,jsonc,toml}'];

const production = ['functions/**/*.{js,jsx,mjs,ts,tsx}'];

const resolveConfig: ResolveConfig<WranglerConfig> = async (config, options) => {
  const inputs = config.main
    ? []
    : production.map(pattern => toEntry(pattern, { production: true, dir: options.configFileDir }));
  for (const { main, build } of [config, ...Object.values(config.env ?? {})]) {
    if (main) inputs.push(toEntryPath(main, { production: true }));
    if (!build?.command) continue;
    const cwd = build.cwd ? toAbsolute(build.cwd, options.cwd) : options.cwd;
    for (const input of options.getInputsFromScripts(build.command, { optionalBinaries: true, cwd }))
      inputs.push({ ...input, dir: input.dir ?? cwd });
  }
  return inputs;
};

const args: Args = {
  config: true,
  boolean: ['dry-run', 'local', 'minify', 'remote', 'test-scheduled'],
  resolveInputs: (parsed, { cwd }) => {
    const [command, id] = parsed._;
    return (command === 'dev' || command === 'deploy') && DEFAULT_EXTENSIONS.has(extname(String(id)))
      ? [toEntryPath(id, { production: true, dir: cwd })]
      : [];
  },
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  production,
  resolveConfig,
  args,
};

export default plugin;
