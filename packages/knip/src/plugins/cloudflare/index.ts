import type { Plugin, ResolveFromAST } from '../../types/config.ts';
import { findImportedCalls, findProperty, getPropertyKey, resolveObjectArg } from '../../typescript/ast-helpers.ts';
import { getStringValue } from '../../typescript/ast-nodes.ts';
import { type Input, toEntryPath } from '../../util/input.ts';

// https://developers.cloudflare.com/cf/projects/cloudflare-config/
// https://github.com/cloudflare/workers-sdk/tree/main/packages/config

const title = 'Cloudflare';

const enablers = ['cf'];

const config = ['cloudflare.config.ts'];

const isWorkerImport = (node: any) =>
  node.type === 'ImportDeclaration' &&
  node.attributes?.some((attr: any) => getPropertyKey(attr) === 'type' && getStringValue(attr.value) === 'cf-worker');

const getEntrypoint = (call: any) => {
  const arg = resolveObjectArg(call.arguments?.[0]);
  if (call.callee.name === 'defineWorker') return getStringValue(findProperty(arg, 'entrypoint'));
  if (call.callee.name === 'defineConfig')
    return getStringValue(findProperty(findProperty(arg, 'worker'), 'entrypoint'));
};

const resolveFromAST: ResolveFromAST = program => {
  const inputs: Input[] = [];

  for (const node of program.body) {
    const specifier = isWorkerImport(node) && getStringValue((node as any).source);
    if (specifier) inputs.push(toEntryPath(specifier, { production: true }));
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
