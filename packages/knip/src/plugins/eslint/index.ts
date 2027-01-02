import type { ParsedArgs } from '../../util/parse-args.ts';
import type { Manifest } from '../../util/package-json.ts';
import type { IsLoadConfig, IsPluginEnabled, Plugin, ResolveConfig, ResolveFromAST } from '../../types/config.ts';
import { arrayify } from '../../util/array.ts';
import { type Input, toDependency, toEntry } from '../../util/input.ts';
import { join } from '../../util/path.ts';
import { hasDependency } from '../../util/plugin.ts';
import { getInputs, isFlatConfig, resolveFormatters, resolvePluginSpecifier, toParser } from './helpers.ts';
import { getInputsFromFlatConfigAST, isFlatConfigExport } from './resolveFromAST.ts';
import type { ESLintConfigDeprecated } from './types.ts';

// https://eslint.org/docs/latest/use/configure/configuration-files
// Deprecated: https://eslint.org/docs/latest/use/configure/configuration-files-deprecated

// Note: shareable configs should use `peerDependencies` for plugins
// https://eslint.org/docs/latest/extend/shareable-configs#publishing-a-shareable-config

const title = 'ESLint';

const enablers = ['eslint', '@eslint/js'];

const isEnabled: IsPluginEnabled = ({ dependencies, manifest }) =>
  hasDependency(dependencies, enablers) ||
  Boolean(manifest.name && /(^eslint-config|\/eslint-config)/.test(manifest.name));

const packageJsonPath = 'eslintConfig';

const config = [
  'eslint.config.{js,cjs,mjs,ts,cts,mts}',
  '.eslintrc',
  '.eslintrc.{js,json,cjs}',
  '.eslintrc.{yml,yaml}',
  'package.json',
];

const isLoadConfig: IsLoadConfig = ({ configFileName, manifest }, dependencies) => {
  // Flat configs (eslint.config.*) are handled by resolveFromAST — skip loading
  if (isFlatConfig(configFileName)) return false;
  if (manifest.getMajor('eslint') === 9 && dependencies.has('eslint-config-next')) return false;
  return true;
};

const resolveConfig: ResolveConfig<ESLintConfigDeprecated> = (localConfig, options) => getInputs(localConfig, options);

const resolveFromAST: ResolveFromAST = (program, options) => {
  if (isFlatConfig(options.configFileName)) return getInputsFromFlatConfigAST(program);
  if (isFlatConfigExport(program)) return { inputs: getInputsFromFlatConfigAST(program), isLoadConfig: false };
  return [];
};

const note = `### ESLint v9

The ESLint plugin config resolver is disabled when using \`eslint-config-next\` (\`next lint\`).

Root cause: [microsoft/rushstack#4965](https://github.com/microsoft/rushstack/issues/4965)/[#5049](https://github.com/microsoft/rushstack/issues/5049)

### ESLint v8

If relying on [configuration cascading](https://eslint.org/docs/v8.x/use/configure/configuration-files#cascading-and-hierarchy),
consider using an extended glob pattern like this:

\`\`\`json
{
  "eslint": ["**/.eslintrc.js"]
}
\`\`\`
`;

/** @public */
export const docs = { note };

const args = {
  config: true,
  alias: { format: ['f'] },
  string: ['rulesdir'],
  resolveInputs: (parsed: ParsedArgs, { manifest }: { manifest: Manifest }) => {
    const inputs: Input[] = [];
    if (parsed['inspect-config']) inputs.push(toDependency('@eslint/config-inspector', { optional: true }));
    if (parsed['format']) for (const input of resolveFormatters(parsed['format'], manifest)) inputs.push(input);
    for (const dir of arrayify(parsed.rulesdir)) inputs.push(toEntry(join(dir, '*.js')));
    const plugins = arrayify(parsed.plugin).flatMap(value => value.match(/[^,\s]+/g) ?? []);
    for (const id of plugins) inputs.push(toDependency(resolvePluginSpecifier(id)));
    for (const id of arrayify(parsed.parser)) inputs.push(toParser(id));
    return inputs;
  },
};

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  packageJsonPath,
  config,
  args,
  isLoadConfig,
  resolveConfig,
  resolveFromAST,
};

export default plugin;
