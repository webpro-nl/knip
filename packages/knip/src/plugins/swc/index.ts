import type { Args } from '../../types/args.ts';
import type { ParseConfig, Plugin, PluginOptions, ResolveConfig } from '../../types/config.ts';
import { arrayify, compact } from '../../util/array.ts';
import { parseJSONC } from '../../util/fs.ts';
import { type Input, toConfig, toModule, toDependency } from '../../util/input.ts';
import type { ParsedArgs } from '../../util/parse-args.ts';
import { isInternal, join, toAbsolute } from '../../util/path.ts';
import type { SWCConfig } from './types.ts';

// https://swc.rs/
// https://swc.rs/docs/configuration/swcrc
// https://github.com/swc-project/pkgs/blob/b81b75001bdd4f6d6a2adc8fa39af444e9240b96/packages/cli/src/swc/options.ts#L36
// https://github.com/swc-project/swc/blob/v1.16.21/crates/swc_cli_impl/src/commands/compile.rs#L43-L45
// https://github.com/swc-project/swc/blob/v1.16.21/crates/swc/src/lib.rs#L740
// https://github.com/swc-project/swc/blob/v1.16.21/crates/swc/src/lib.rs#L1407-L1456
// https://github.com/dprint/jsonc-parser/blob/0.26.2/src/scanner.rs#L75
// https://github.com/dprint/jsonc-parser/blob/0.26.2/src/string.rs#L113-L196
// https://github.com/swc-project/swc/blob/v1.16.21/crates/swc/src/config/mod.rs#L1115-L1122

const title = 'SWC';

const enablers = ['@swc/core'];

const config: string[] = ['.swcrc'];

const tokenPattern = /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g;

const normalizeString = (token: string) => {
  if (token[0] === '/') return token;
  const isSingleQuoted = token[0] === "'";
  const value = token.slice(1, -1).replace(/\\([\s\S])|[\p{Cc}"]/gu, (match, escaped: string | undefined) => {
    if (escaped !== undefined) {
      if (isSingleQuoted && escaped === "'") return "'";
      if (isSingleQuoted && escaped === '"') return "\\'";
      return match;
    }
    return match === '"' ? '\\"' : `\\u${match.charCodeAt(0).toString(16).padStart(4, '0')}`;
  });
  return `"${value}"`;
};

const parseConfig: ParseConfig = source => {
  const stripped = source.replace(/^\uFEFF+/, '');
  return parseJSONC('.swcrc', stripped.replace(tokenPattern, normalizeString));
};

const getConfigFile = (parsed: ParsedArgs) => {
  const files = arrayify(parsed['config-file']);
  for (let i = files.length - 1; i >= 0; i--) if (files[i]) return files[i];
};

const getModuleCwds = (options: PluginOptions) => {
  const cwds = new Set<string>();
  for (const { args, cwd } of options.configArgs ?? []) {
    const configFile = getConfigFile(args);
    if (configFile) {
      if (toAbsolute(configFile, cwd) === options.configFilePath) cwds.add(cwd);
    } else if (options.configFilePath === join(cwd, '.swcrc') && args.swcrc !== false) {
      cwds.add(cwd);
    }
  }
  return cwds.size ? cwds : [options.cwd];
};

const resolveConfig: ResolveConfig<SWCConfig | SWCConfig[]> = async (config, options) => {
  const plugins: string[] = [];
  const inputs: Input[] = [];
  const dependencyOptions = { dir: options.cwd, alsoReferenceOwner: true };
  for (const item of [config].flat()) {
    for (const [id] of item?.jsc?.experimental?.plugins ?? []) plugins.push(id);
    if (item?.jsc?.externalHelpers)
      inputs.push(toDependency('@swc/helpers', { ...dependencyOptions, production: true }));
  }
  let moduleCwds: Iterable<string> | undefined;
  for (const id of compact(plugins)) {
    if (isInternal(id)) {
      moduleCwds ??= getModuleCwds(options);
      for (const dir of moduleCwds) inputs.push(toModule(id, { dir }));
    } else inputs.push(toDependency(id, dependencyOptions));
  }
  return inputs;
};

const args: Args = {
  binaries: ['swc', 'swcx'],
  string: ['config-file'],
  passToConfig: true,
  resolveInputs: (parsed, { cwd }) => {
    const configFile = getConfigFile(parsed);
    return configFile ? [toConfig('swc', configFile, { dir: cwd })] : [];
  },
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  parseConfig,
  resolveConfig,
  args,
};

export default plugin;
