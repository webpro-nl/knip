import type { Args } from '../../types/args.ts';
import type { IsLoadConfig, Plugin, ResolveConfig, ResolveFromAST } from '../../types/config.ts';
import { getPropertyKey, unwrapExpression } from '../../typescript/ast-helpers.ts';
import { getStringValue } from '../../typescript/ast-nodes.ts';
import { type Input, toConfig, toDependency, toEntryPath } from '../../util/input.ts';
import type { ArtilleryScript } from './types.ts';

// https://www.artillery.io/docs/reference/test-script
// https://github.com/artilleryio/artillery/blob/artillery-2.0.32/packages/core/lib/runner.js (engines)
// https://github.com/artilleryio/artillery/blob/artillery-2.0.32/packages/artillery/lib/load-plugins.js (plugins)
// https://github.com/artilleryio/artillery/blob/artillery-2.0.34/packages/artillery/lib/builtin-packages.ts (bundled)

const title = 'Artillery';

const enablers = ['artillery'];

const runCommands = new Set(['run', 'run-fargate', 'run-lambda']);

const builtinEngines = new Set(['http', 'socketio', 'ws']);

const bundledPackages = new Set([
  'artillery-engine-playwright',
  'artillery-plugin-apdex',
  'artillery-plugin-ensure',
  'artillery-plugin-expect',
  'artillery-plugin-fake-data',
  'artillery-plugin-metrics-by-endpoint',
  'artillery-plugin-publish-metrics',
  'artillery-plugin-slack',
]);

const isLoadConfig: IsLoadConfig = ({ configFileName }) => /\.(json|ya?ml)$/.test(configFileName);

type Section = NonNullable<ArtilleryScript['config']>;

const toPackage = (name: string) => toDependency(name, { optional: bundledPackages.has(name) });

const addSection = (inputs: Input[], section: Partial<Section> | undefined) => {
  for (const name in section?.engines ?? {}) {
    if (!builtinEngines.has(name)) inputs.push(toPackage(`artillery-engine-${name}`));
  }
  for (const name in section?.plugins ?? {}) inputs.push(toPackage(`artillery-plugin-${name}`));
};

const resolveScript = (script: ArtilleryScript): Input[] => {
  const inputs: Input[] = [];
  const config = script.config;
  addSection(inputs, config);
  const environments = config?.environments ?? {};
  for (const name in environments) addSection(inputs, environments[name]);
  const processor = config?.processor;
  if (processor) inputs.push(toEntryPath(processor));
  return inputs;
};

const toValue = (expression: any): unknown => {
  const node = unwrapExpression(expression);
  if (node?.type === 'ObjectExpression') {
    const values: Record<string, unknown> = {};
    for (const prop of node.properties) {
      if (prop.type !== 'Property' || prop.computed) continue;
      const key = getPropertyKey(prop);
      if (key) values[key] = toValue(prop.value);
    }
    return values;
  }
  return getStringValue(node);
};

const resolveConfig: ResolveConfig<ArtilleryScript> = resolveScript;

const resolveFromAST: ResolveFromAST = program => {
  const script: Record<string, unknown> = {};
  for (const statement of program.body) {
    if (statement.type !== 'ExportNamedDeclaration' || statement.declaration?.type !== 'VariableDeclaration') continue;
    for (const declarator of statement.declaration.declarations) {
      const name = declarator.id.type === 'Identifier' ? declarator.id.name : undefined;
      if (name === 'config') script[name] = toValue(declarator.init);
    }
  }
  return resolveScript(script);
};

const args: Args = {
  boolean: ['insecure', 'record'],
  alias: { insecure: ['k'], quiet: ['q'] },
  config: true,
  resolveInputs: (parsed, { cwd }) => {
    if (!runCommands.has(parsed._[0])) return [];
    const scripts = [...parsed._.slice(1), ...(parsed['--'] ?? [])];
    return scripts.map(id => toConfig('artillery', id, { dir: cwd }));
  },
};

const plugin: Plugin = {
  title,
  enablers,
  isLoadConfig,
  resolveConfig,
  resolveFromAST,
  args,
};

export default plugin;
