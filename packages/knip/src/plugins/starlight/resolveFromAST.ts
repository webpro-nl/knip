import type { ResolveFromAST } from '../../types/config.ts';
import { findImportedCallArg, getPropertyValues } from '../../typescript/ast-helpers.ts';
import { type Input, toEntry, toModule } from '../../util/input.ts';
import { isInternal } from '../../util/path.ts';

// https://github.com/withastro/starlight/blob/%40astrojs/starlight%400.43.4/packages/starlight/src/integrations/vite-virtual-modules.ts#L48-L49

const toInput = (id: string) =>
  isInternal(id) ? toEntry(id, { production: true }) : toModule(id, { production: true });

export const resolveFromAST: ResolveFromAST = program => {
  const starlightConfig = findImportedCallArg(program, '@astrojs/starlight');
  if (!starlightConfig) return [];

  const inputs: Input[] = [];
  for (const id of getPropertyValues(starlightConfig, 'components')) inputs.push(toInput(id));
  for (const id of getPropertyValues(starlightConfig, 'customCss')) inputs.push(toInput(id));
  for (const id of getPropertyValues(starlightConfig, 'routeMiddleware')) inputs.push(toInput(id));
  return inputs;
};
