import type { Plugin, ResolveFromAST } from '../../types/config.ts';
import { getStaticConfig } from '../../typescript/ast-helpers.ts';
import { type Input, toEntry, toEntryPath } from '../../util/input.ts';
import type { SanityCliConfig } from './types.ts';

// https://www.sanity.io/docs/configuration
// https://github.com/sanity-io/cli/blob/dfcaef09637bb5e926b1bd271856e4bc2a2a1d92/packages/@sanity/cli-build/src/actions/build/writeSanityRuntime.ts#L173-L176

const title = 'Sanity';

const enablers = ['sanity'];

const config = ['sanity.cli.{ts,js}'];

const entry = ['sanity.config.{js,jsx,ts,tsx}', 'sanity.blueprint.{ts,js,json}'];

const defineCliConfig = { module: 'sanity/cli', name: 'defineCliConfig' };

const resolveFromAST: ResolveFromAST = (program, options) => {
  const inputs: Input[] = [];
  if (!options.config.entry) for (const id of entry) inputs.push(toEntry(id));
  const config: SanityCliConfig | undefined = getStaticConfig(program, { app: { entry: true } }, defineCliConfig);
  if (config?.app?.entry) inputs.push(toEntryPath(config.app.entry, { production: true }));
  return inputs;
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  entry,
  resolveFromAST,
};

export default plugin;
