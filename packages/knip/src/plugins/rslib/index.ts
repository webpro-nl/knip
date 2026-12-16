import type { Plugin, ResolveFromAST } from '../../types/config.ts';
import { collectPropertyValues } from '../../typescript/ast-helpers.ts';
import { toEntry } from '../../util/input.ts';

// https://rslib.rs/guide/basic/configure-rslib

const title = 'Rslib';

const enablers = ['@rslib/core'];

const config = ['rslib*.config.{mjs,ts,js,cjs,mts,cts}'];

const resolveFromAST: ResolveFromAST = program =>
  Array.from(collectPropertyValues(program, 'entry'), id =>
    toEntry(id, { production: true, allowIncludeExports: true })
  );

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveFromAST,
};

export default plugin;
