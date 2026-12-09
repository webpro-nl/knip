import { IMPORT_FLAGS } from '../../../constants.ts';
import type { PluginVisitorContext, PluginVisitorObject } from '../../../types/config.ts';
import { addNamedImportLocals } from '../../../typescript/ast-helpers.ts';
import { getStringValue, isStringLiteral } from '../../../typescript/ast-nodes.ts';
import { isShadowed } from '../../../typescript/visitors/walk.ts';

export function createImportSyncVisitor(ctx: PluginVisitorContext): PluginVisitorObject {
  const names = new Set<string>();

  return {
    Program(node) {
      names.clear();
      addNamedImportLocals(names, node, '@embroider/macros', ['importSync']);
    },
    CallExpression(node) {
      const argument = node.arguments[0];
      if (
        names.size === 0 ||
        node.callee.type !== 'Identifier' ||
        !names.has(node.callee.name) ||
        isShadowed(node.callee.name, node.callee.start) ||
        !isStringLiteral(argument)
      )
        return;
      ctx.addImport(getStringValue(argument)!, argument.start, IMPORT_FLAGS.OPAQUE);
    },
  };
}
