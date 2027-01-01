import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveFromAST } from '../../types/config.ts';
import { collectPropertyValues } from '../../typescript/ast-helpers.ts';
import { arrayify } from '../../util/array.ts';
import { toEntry, toEntryPath } from '../../util/input.ts';

// https://rolldown.rs
// https://github.com/rolldown/rolldown/blob/v1.5.1/packages/rolldown/src/cli/arguments/alias.ts

const title = 'Rolldown';

const enablers = ['rolldown'];

const config = ['rolldown.config.{js,cjs,mjs,ts,cts,mts}'];

const resolveFromAST: ResolveFromAST = (program, { configFileDir }) =>
  Array.from(collectPropertyValues(program, 'input', configFileDir), id => toEntry(id, { production: true }));

const args: Args = {
  config: true,
  string: ['input'],
  resolveInputs: (parsed, { cwd }) =>
    [...parsed._, ...arrayify(parsed.input)].map(id => toEntryPath(id, { dir: cwd, production: true })),
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveFromAST,
  args,
};

export default plugin;
