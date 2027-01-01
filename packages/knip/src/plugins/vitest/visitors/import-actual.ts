import { IMPORT_FLAGS } from '../../../constants.ts';
import type { PluginVisitorContext, PluginVisitorObject } from '../../../types/config.ts';
import { addNamedImportLocals } from '../../../typescript/ast-helpers.ts';
import { getStringValue, isStringLiteral } from '../../../typescript/ast-nodes.ts';
import { isShadowed } from '../../../typescript/visitors/walk.ts';

export function createImportActualVisitor(ctx: PluginVisitorContext): PluginVisitorObject {
  const viNames = new Set<string>();

  return {
    Program(node) {
      viNames.clear();
      viNames.add('vi');
      addNamedImportLocals(viNames, node, 'vitest', ['vi']);
    },
    CallExpression(node) {
      const argument = node.arguments[0];
      const callee = node.callee;
      if (
        !isStringLiteral(argument) ||
        callee.type !== 'MemberExpression' ||
        callee.computed ||
        callee.object.type !== 'Identifier' ||
        !viNames.has(callee.object.name) ||
        isShadowed(callee.object.name, callee.object.start) ||
        callee.property.type !== 'Identifier' ||
        callee.property.name !== 'importActual'
      )
        return;

      ctx.addImport(getStringValue(argument)!, argument.start, IMPORT_FLAGS.SIDE_EFFECTS);
    },
  };
}
