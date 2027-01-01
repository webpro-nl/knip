import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveFromAST } from '../../types/config.ts';
import { collectPropertyValues } from '../../typescript/ast-helpers.ts';
import { arrayify } from '../../util/array.ts';
import { toEntry, toEntryPath } from '../../util/input.ts';
import { toAbsolute } from '../../util/path.ts';

// https://esbuild.github.io/api/#entry-points
// https://esbuild.github.io/api/#inject

const title = 'esbuild';

const enablers = ['esbuild'];

const config = ['esbuild.config.{js,mjs,cjs,ts,mts,cts}', 'esbuild.{js,mjs,cjs,ts,mts,cts}'];

const resolveFromAST: ResolveFromAST = (program, { configFileDir }) => [
  ...[...collectPropertyValues(program, 'entryPoints', configFileDir), ...collectPropertyValues(program, 'in')].map(
    id => toEntry(toAbsolute(id, configFileDir), { production: true })
  ),
  ...Array.from(collectPropertyValues(program, 'inject', configFileDir), id => toEntryPath(id, { production: true })),
];

const args: Args = {
  args: (args: string[]) => args.map(arg => arg.replace(/^--inject:/, '--inject=')),
  boolean: true,
  string: ['inject'],
  resolveInputs: (parsed, { cwd }) => [
    ...parsed._.map(id => toEntry(id, { production: true })),
    ...arrayify(parsed.inject).map(id => toEntryPath(id, { dir: cwd, production: true })),
  ],
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveFromAST,
  args,
};

export default plugin;
