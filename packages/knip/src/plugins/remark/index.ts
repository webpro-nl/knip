import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { type Input, toConfig } from '../../util/input.ts';
import type { RemarkConfig } from './types.ts';
import { resolveLoadPluginStylePluginName } from './helpers.ts';

// https://github.com/remarkjs/remark/blob/main/packages/remark-cli/readme.md

const title = 'Remark';

const enablers = ['remark-cli'];

const packageJsonPath = 'remarkConfig';

const config = ['package.json', '.remarkrc', '.remarkrc.json', '.remarkrc.{js,cjs,mjs}', '.remarkrc.{yml,yaml}'];

const resolveConfig: ResolveConfig<RemarkConfig> = (config, options) => {
  const plugins = config?.plugins;
  if (!plugins || typeof plugins !== 'object') return [];
  const manifests = [options.getManifest?.(options.configFileDir), options.manifest, options.rootManifest];
  const dependencyOptions = { dir: options.cwd, alsoReferenceOwner: true };
  const inputs: Input[] = [];
  for (const plugin of Array.isArray(plugins) ? plugins : Object.entries(plugins)) {
    const [id, value] = Array.isArray(plugin) ? plugin : [plugin];
    if (typeof id !== 'string' || !id) continue;
    const opts = value === false ? { ...dependencyOptions, optional: true } : dependencyOptions;
    // Resolve a remark plugin specifier from all possible dependency name variations.
    //
    // remark-cli configures `pluginPrefix: 'remark'`; unified-engine forwards this
    // to load-plugin, which prefers the prefixed name and falls back to the raw
    // identifier + supports scoped modules.
    //
    // https://github.com/remarkjs/remark/blob/334415d7552f2ffa359a23efc100345e7ed7a9f7/packages/remark-cli/cli.js#L36
    // https://github.com/unifiedjs/unified-engine/blob/6f35eaedc659e6edd5392f9ef0cf49bc51f3feab/lib/configuration.js#L423-L426
    // https://github.com/wooorm/load-plugin/blob/4a1b7231e20f64be52625ff3469bbf111dda5949/lib/index.js#L91-L101
    inputs.push(resolveLoadPluginStylePluginName('remark-', id, manifests, opts));
  }
  return inputs;
};

// https://github.com/unifiedjs/unified-args/blob/44175c434dac80dc09551d8911d6f4fabbb2d1de/lib/parse-argv.js#L180-L226
const args: Args = {
  alias: { 'rc-path': ['r'], use: ['u'] },
  string: ['rc-path', 'use', 'report'],
  resolveInputs: (parsed, { cwd, manifest }) => {
    const inputs: Input[] = [];
    const rcPath = [parsed['rc-path']].flat().at(-1);
    if (rcPath) inputs.push(toConfig('remark', String(rcPath), { dir: cwd }));

    const addInput = (prefix: string, value: unknown) => {
      if (!value) return;
      const id = String(value).replace(/=.*/s, '');
      if (id) inputs.push(resolveLoadPluginStylePluginName(prefix, id, manifest));
    };
    for (const value of [parsed.use].flat()) addInput('remark-', value);
    addInput('vfile-reporter-', [parsed.report].flat().at(-1));
    return inputs;
  },
};

const plugin: Plugin = {
  title,
  enablers,
  packageJsonPath,
  config,
  resolveConfig,
  args,
};

export default plugin;
