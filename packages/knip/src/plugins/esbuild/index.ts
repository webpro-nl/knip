import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveFromAST } from '../../types/config.ts';
import { collectPropertyValues } from '../../typescript/ast-helpers.ts';
import { toEntry } from '../../util/input.ts';
import { join } from '../../util/path.ts';

// https://esbuild.github.io/api/#entry-points

const title = 'esbuild';

const enablers = ['esbuild'];

const config = ['esbuild.config.{js,mjs,cjs,ts,mts,cts}', 'esbuild.{js,mjs,cjs,ts,mts,cts}'];

const resolveFromAST: ResolveFromAST = (program, { configFileDir }) =>
  Array.from(collectPropertyValues(program, 'entryPoints'), id =>
    toEntry(join(configFileDir, id), { production: true })
  );

const args: Args = {
  boolean: true,
  resolveInputs: parsed => parsed._.map(id => toEntry(id, { production: true })),
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveFromAST,
  args,
};

export default plugin;
