import type { CallExpression } from 'oxc-parser';
import type { Plugin, ResolveFromAST } from '../../types/config.ts';
import { findImportedCalls, findProperty, getPropertyKey, resolveObjectArg } from '../../typescript/ast-helpers.ts';
import { getStringValue } from '../../typescript/ast-nodes.ts';
import { type Input, toEntryPath } from '../../util/input.ts';

// https://developers.cloudflare.com/cf/projects/cloudflare-config/
// https://github.com/cloudflare/cf/blob/fc9d819f5bc4abb1f086e50eb39c833dbf7d45b3/packages/cli/src/lib/project-settings.ts#L27-L46
// https://github.com/cloudflare/workers-sdk/blob/c813f6802038f4d89d971f2dbeb2458b5db4f09f/packages/config/src/load.ts#L106-L136

const title = 'Cloudflare';

const enablers = ['cf'];

const config = ['cloudflare.config.ts'];

const getEntrypoint = (call: CallExpression) => {
  if (call.callee.type !== 'Identifier') return;
  const arg = resolveObjectArg(call.arguments[0]);
  if (call.callee.name === 'defineWorker') return getStringValue(findProperty(arg, 'entrypoint'));
  if (call.callee.name === 'defineConfig')
    return getStringValue(findProperty(findProperty(arg, 'worker'), 'entrypoint'));
};

const resolveFromAST: ResolveFromAST = program => {
  const inputs: Input[] = [];

  for (const node of program.body) {
    if (node.type !== 'ImportDeclaration') continue;
    const isWorker = node.attributes.some(attr => getPropertyKey(attr) === 'type' && attr.value.value === 'cf-worker');
    if (isWorker) inputs.push(toEntryPath(node.source.value, { production: true }));
  }

  for (const call of findImportedCalls(program, 'cf/config')) {
    const specifier = getEntrypoint(call);
    if (specifier) inputs.push(toEntryPath(specifier, { production: true }));
  }

  return inputs;
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  resolveFromAST,
};

export default plugin;
