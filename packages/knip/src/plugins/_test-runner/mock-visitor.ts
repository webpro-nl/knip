import { IMPORT_FLAGS } from '../../constants.ts';
import type { PluginVisitorContext, PluginVisitorObject } from '../../types/config.ts';
import { addNamedImportLocals } from '../../typescript/ast-helpers.ts';
import { getStringValue, isStringLiteral } from '../../typescript/ast-nodes.ts';
import { isShadowed } from '../../typescript/visitors/walk.ts';

interface MockVisitorOptions {
  module: string;
  objects: string[];
  methods: string[];
}

export function createMockVisitor(
  ctx: PluginVisitorContext,
  { module, objects, methods }: MockVisitorOptions
): PluginVisitorObject {
  const objectNames = new Set<string>();
  const methodNames = new Set(methods);

  return {
    Program(node) {
      objectNames.clear();
      addNamedImportLocals(objectNames, node, module, objects);
    },
    CallExpression(node) {
      if (objectNames.size === 0) return;
      const argument = node.arguments[0];
      const factory = node.arguments[1];
      const factoryBody =
        factory?.type === 'ArrowFunctionExpression' &&
        factory.body.type === 'ParenthesizedExpression' &&
        factory.body.expression.type === 'ObjectExpression'
          ? factory.body.expression
          : undefined;
      if (
        argument?.type !== 'ImportExpression' ||
        !isStringLiteral(argument.source) ||
        factory?.type !== 'ArrowFunctionExpression' ||
        !factoryBody ||
        factory.async ||
        factory.params.length > 0 ||
        factoryBody.properties.some(property => property.type === 'SpreadElement') ||
        node.callee.type !== 'MemberExpression' ||
        node.callee.computed ||
        node.callee.object.type !== 'Identifier' ||
        !objectNames.has(node.callee.object.name) ||
        isShadowed(node.callee.object.name, node.callee.object.start) ||
        node.callee.property.type !== 'Identifier' ||
        !methodNames.has(node.callee.property.name)
      )
        return;

      ctx.markImportExpressionHandled(argument.start);
      ctx.addImport(getStringValue(argument.source)!, argument.source.start, IMPORT_FLAGS.SIDE_EFFECTS);
    },
  };
}
