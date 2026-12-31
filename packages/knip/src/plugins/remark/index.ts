import type { Args } from '../../types/args.ts';
import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { type Input, isDependency } from '../../util/input.ts';
import type { RemarkConfig } from './types.ts';
import { resolveLoadPluginStylePluginName } from './helpers.ts';

// https://github.com/remarkjs/remark/blob/main/packages/remark-cli/readme.md

const title = 'Remark';

const enablers = ['remark-cli'];

const packageJsonPath = 'remarkConfig';

const config = ['package.json', '.remarkrc', '.remarkrc.json', '.remarkrc.{js,cjs,mjs}', '.remarkrc.{yml,yaml}'];

const resolveConfig: ResolveConfig<RemarkConfig> = (config, options) => {
  const plugins = config.plugins ?? [];
  const inputs: Input[] = [];
  for (const plugin of Array.isArray(plugins) ? plugins : Object.entries(plugins)) {
    const [id, value] = Array.isArray(plugin) ? plugin : [plugin];
    if (typeof id !== 'string') continue;
    // Resolve a remark plugin specifier from all possible dependency name variations.
    //
    // remark-cli configures `pluginPrefix: 'remark'`; unified-engine forwards this
    // to load-plugin, which prefers the prefixed name and falls back to the raw
    // identifier + supports scoped modules.
    //
    // https://github.com/remarkjs/remark/blob/334415d7552f2ffa359a23efc100345e7ed7a9f7/packages/remark-cli/cli.js#L36
    // https://github.com/unifiedjs/unified-engine/blob/6f35eaedc659e6edd5392f9ef0cf49bc51f3feab/lib/configuration.js#L423-L426
    // https://github.com/wooorm/load-plugin/blob/4a1b7231e20f64be52625ff3469bbf111dda5949/lib/index.js#L91-L101
    const input = resolveLoadPluginStylePluginName('remark-', id, options.manifest);
    if (value === false && isDependency(input)) input.optional = true;
    inputs.push(input);
  }
  return inputs;
};

// https://github.com/unifiedjs/unified-args/blob/44175c434dac80dc09551d8911d6f4fabbb2d1de/lib/parse-argv.js#L180-L226
const args: Args = {
  alias: { 'rc-path': ['r'], use: ['u'] },
  config: ['rc-path'],
  string: ['use'],
  resolveInputs: (parsed, { manifest }) =>
    [parsed.use]
      .flat()
      .flatMap(value =>
        value ? [resolveLoadPluginStylePluginName('remark-', String(value).replace(/=.*/s, ''), manifest)] : []
      ),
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
