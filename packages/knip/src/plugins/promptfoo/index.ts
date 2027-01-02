import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { type Input, toDependency, toEntry } from '../../util/input.ts';
import { toAbsolute } from '../../util/path.ts';
import { isObject } from '../../util/validation.ts';
import type { PromptfooConfig } from './types.ts';

// https://www.promptfoo.dev/docs/configuration/reference/
// https://github.com/promptfoo/promptfoo/blob/15b41af8dd509410adedaa17012ab16168fdcf3a/src/util/config/extensions.ts#L5-L15
// https://github.com/promptfoo/promptfoo/blob/15b41af8dd509410adedaa17012ab16168fdcf3a/src/util/functions/loadFunction.ts#L103-L155
// https://github.com/promptfoo/promptfoo/blob/15b41af8dd509410adedaa17012ab16168fdcf3a/src/providers/packageParser.ts#L13-L24

const title = 'promptfoo';

const enablers = ['promptfoo'];

const config = ['promptfooconfig.{yaml,yml,json,js,cjs,mjs,ts,cts,mts}'];

const args = {
  binaries: ['promptfoo', 'pf'],
  config: true,
};

// An export can follow the path, e.g. `file://hooks.js:beforeAll`
const scriptRe = /^(?:file:\/\/)?(.+\.[cm]?[jt]s)(?::[^:]+)?$/i;

// Without `file://` a provider, MCP server or auth script starts with a dot. Other strings can be prose or test data.
const referenceRe = /^(?:file:\/\/|\.\.?\/)/;

// `package:name:export`
const packageRe = /^package:([^:]+):/;

const collectStrings = (value: unknown, seen = new Set<unknown>()): string[] => {
  if (typeof value === 'string') return [value];
  if (!value || typeof value !== 'object' || seen.has(value)) return [];
  seen.add(value);
  return Object.values(value).flatMap(item => collectStrings(item, seen));
};

const resolveConfig: ResolveConfig<PromptfooConfig> = (config, { configFileDir }) => {
  const inputs: Input[] = [];

  const addScript = (value: unknown) => {
    const filePath = typeof value === 'string' && value.match(scriptRe)?.[1];
    if (filePath) inputs.push(toEntry(toAbsolute(filePath, configFileDir)));
  };

  // Any option can refer to a file or package (providers, assertions, transforms, extensions, tools, etc.)
  for (const value of collectStrings(config)) {
    if (referenceRe.test(value)) addScript(value);
    const packageName = value.match(packageRe)?.[1];
    if (packageName) inputs.push(toDependency(packageName));
  }

  // These options also take a path without `file://` or a leading dot
  for (const item of [config.prompts, config.providers, config.targets, config.tests].flat()) {
    addScript(isObject(item) ? (item.id ?? item.path) : item);
  }
  for (const value of Object.values(config.nunjucksFilters ?? {})) addScript(value);

  return inputs;
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  args,
  resolveConfig,
};

export default plugin;
