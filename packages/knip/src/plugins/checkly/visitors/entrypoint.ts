import { IMPORT_FLAGS } from '../../../constants.ts';
import type { PluginVisitorContext, PluginVisitorObject } from '../../../types/config.ts';
import { getPropertyValues, unwrapExpression } from '../../../typescript/ast-helpers.ts';
import { dirname } from '../../../util/path.ts';

export function createEntrypointVisitor(ctx: PluginVisitorContext): PluginVisitorObject {
  return {
    NewExpression(node) {
      const props = unwrapExpression(node.arguments[1]);
      if (props?.type !== 'ObjectExpression' || !ctx.sourceText.includes('checkly/constructs')) return;
      const dir = dirname(ctx.filePath);
      for (const prop of props.properties) {
        if (prop.type !== 'Property') continue;
        for (const id of getPropertyValues(prop.value, 'entrypoint', dir)) {
          ctx.addImport(id, prop.value.start, IMPORT_FLAGS.ENTRY);
        }
      }
    },
  };
}
