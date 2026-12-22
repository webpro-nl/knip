import type { ResolveFromAST } from '../../types/config.ts';
import { collectPropertyValues } from '../../typescript/ast-helpers.ts';
import { toEntry } from '../../util/input.ts';
import { toAbsolute } from '../../util/path.ts';
import type { MutatorObject, OverrideInput } from './types.ts';

const PATH_KEY: keyof MutatorObject = 'path';
const TRANSFORMER_KEY: keyof OverrideInput = 'transformer';

// Paths resolve from the config file's directory, or from `output.workspace`
export const resolveFromAST: ResolveFromAST = (program, { configFileDir }) => {
  const values = [...collectPropertyValues(program, PATH_KEY), ...collectPropertyValues(program, TRANSFORMER_KEY)];
  const workspaces = Array.from(collectPropertyValues(program, 'workspace'), dir => toAbsolute(dir, configFileDir));
  return [configFileDir, ...workspaces].flatMap(dir => values.map(id => toEntry(id, { dir })));
};
