import { Visitor } from 'oxc-parser';
import type { ResolveFromAST } from '../../types/config.ts';
import { findProperty, getPropertyValues } from '../../typescript/ast-helpers.ts';
import { getStringValue } from '../../typescript/ast-nodes.ts';
import { type Input, toEntry } from '../../util/input.ts';
import { toAbsolute } from '../../util/path.ts';
import type { MutatorObject, OverrideInput } from './types.ts';

const PATH_KEY: keyof MutatorObject = 'path';
const TRANSFORMER_KEY: keyof OverrideInput = 'transformer';

// Paths resolve from the config file's directory, and paths in `output` from its `workspace` (except `override.mcp`)
export const resolveFromAST: ResolveFromAST = (program, { configFileDir }) => {
  const inputs: Input[] = [];
  const workspaces = new Map<unknown, string>();
  const dirs = [configFileDir];
  new Visitor({
    ObjectExpression(node) {
      const output = findProperty(node, 'output');
      const workspace = getStringValue(findProperty(output, 'workspace'));
      if (workspace) workspaces.set(output, toAbsolute(workspace, configFileDir));
      const mcp = findProperty(node, 'mcp');
      if (mcp) workspaces.set(mcp, configFileDir);
      const dir = workspaces.get(node);
      if (dir) dirs.push(dir);
      for (const key of [PATH_KEY, TRANSFORMER_KEY]) {
        for (const id of getPropertyValues(node, key)) inputs.push(toEntry(id, { dir: dirs.at(-1) }));
      }
    },
    'ObjectExpression:exit'(node) {
      if (workspaces.has(node)) dirs.pop();
    },
  }).visit(program);
  return inputs;
};
