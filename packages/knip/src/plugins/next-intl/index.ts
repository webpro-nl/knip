import type { Plugin, ResolveFromAST } from '../../types/config.ts';
import { findImportedCalls, findProperty } from '../../typescript/ast-helpers.ts';
import { getStringValue } from '../../typescript/ast-nodes.ts';
import { toEntry, toEntryPath } from '../../util/input.ts';

// https://next-intl.dev/docs/usage/plugin
// https://github.com/amannn/next-intl/blob/v4.13.4/packages/next-intl/src/plugin/getNextConfig.tsx#L37-L81

const title = 'next-intl';

const enablers = ['next-intl'];

const config = ['next.config.{js,ts,mjs,mts}'];

const production = ['{src/,}i18n/request.{js,jsx,ts,tsx}'];

const resolveFromAST: ResolveFromAST = program => {
  for (const call of findImportedCalls(program, 'next-intl/plugin')) {
    const arg = call.arguments[0];
    const path = getStringValue(arg) ?? getStringValue(findProperty(arg, 'requestConfig'));
    if (path) return [toEntryPath(path, { production: true })];
  }
  return production.map(id => toEntry(id, { production: true }));
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  production,
  resolveFromAST,
};

export default plugin;
