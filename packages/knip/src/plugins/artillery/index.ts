import type { Args } from '../../types/args.ts';
import type { IsLoadConfig, Plugin, ResolveConfig, ResolveFromAST } from '../../types/config.ts';
import { getPropertyKey, unwrapExpression } from '../../typescript/ast-helpers.ts';
import { getStringValue } from '../../typescript/ast-nodes.ts';
import { type Input, toConfig, toDependency, toEntryPath } from '../../util/input.ts';
import type { ArtilleryScript } from './types.ts';

// https://www.artillery.io/docs/reference/test-script
// https://github.com/artilleryio/artillery/blob/artillery-2.0.32/packages/core/lib/runner.js (engines)
// https://github.com/artilleryio/artillery/blob/artillery-2.0.32/packages/artillery/lib/load-plugins.js (plugins)

const title = 'Artillery';

const enablers = ['artillery'];

const runCommands = new Set(['run', 'run-aci', 'run-fargate', 'run-lambda']);

const builtinEngines = new Set(['http', 'socketio', 'ws']);

const builtinPlugins = new Set(['apdex', 'ensure', 'expect', 'metrics-by-endpoint', 'publish-metrics', 'slack']);

const isLoadConfig: IsLoadConfig = ({ configFileName }) => /\.(json|ya?ml)$/.test(configFileName);

type Section = NonNullable<ArtilleryScript['config']>;

const addEngine = (inputs: Input[], name: string) => {
  if (!builtinEngines.has(name)) inputs.push(toDependency(`artillery-engine-${name}`));
};

const addSection = (inputs: Input[], section: Partial<Section> | undefined, pluginsScope?: string) => {
  for (const name in section?.engines ?? {}) addEngine(inputs, name);
  const plugins = section?.plugins ?? {};
  for (const name in plugins) {
    const scope = plugins[name]?.scope ?? pluginsScope;
    if (scope) inputs.push(toDependency(scope + name));
    else if (!builtinPlugins.has(name)) inputs.push(toDependency(`artillery-plugin-${name}`));
  }
};

const resolveScript = (script: ArtilleryScript): Input[] => {
  const inputs: Input[] = [];
  const config = script.config;
  addSection(inputs, config, config?.pluginsScope);
  const environments = config?.environments ?? {};
  for (const name in environments) addSection(inputs, environments[name], config?.pluginsScope);
  if (Array.isArray(script.scenarios)) {
    for (const scenario of script.scenarios) {
      const engine = scenario?.engine;
      if (engine) addEngine(inputs, engine);
    }
  }
  const processor = config?.processor;
  if (processor) inputs.push(toEntryPath(processor));
  return inputs;
};

const toValue = (expression: any): unknown => {
  const node = unwrapExpression(expression);
  if (node?.type === 'ArrayExpression') {
    const values = [];
    for (const element of node.elements) values.push(toValue(element));
    return values;
  }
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

const resolveConfig: ResolveConfig<ArtilleryScript> = script => resolveScript(script);

const resolveFromAST: ResolveFromAST = program => {
  const script: Record<string, unknown> = {};
  for (const statement of program.body) {
    if (statement.type !== 'ExportNamedDeclaration' || statement.declaration?.type !== 'VariableDeclaration') continue;
    for (const declarator of statement.declaration.declarations) {
      const name = declarator.id.type === 'Identifier' ? declarator.id.name : undefined;
      if (name === 'config' || name === 'scenarios') script[name] = toValue(declarator.init);
    }
  }
  return resolveScript(script);
};

const args: Args = {
  boolean: ['insecure', 'no-assign-public-ip', 'quiet', 'record', 'solo', 'spot'],
  alias: { config: ['c'], insecure: ['k'], quiet: ['q'], solo: ['s'] },
  resolveInputs: (parsed, { cwd }) => {
    if (!runCommands.has(parsed._[0])) return [];
    const scripts = [...parsed._.slice(1), ...(parsed['--'] ?? [])];
    if (parsed.config) scripts.push(parsed.config);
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
