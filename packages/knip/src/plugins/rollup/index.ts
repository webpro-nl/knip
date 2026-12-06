import type { Args } from '../../types/args.ts';
import type { IsPluginEnabled, Plugin, ResolveFromAST } from '../../types/config.ts';
import { collectPropertyValues } from '../../typescript/ast-helpers.ts';
import { toEntry, toModule } from '../../util/input.ts';
import type { Manifest } from '../../util/package-json.ts';
import { hasDependency } from '../../util/plugin.ts';

// https://rollupjs.org/guide/en/#configuration-files

const title = 'Rollup';

const enablers = ['rollup'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const config = ['rollup.config.{js,cjs,mjs,ts}'];

// https://github.com/rollup/rollup/blob/f7026ae74d6bf9927402a937bd7c46e0e927bc63/cli/run/commandPlugins.ts#L28-L82
const toPluginInputs = (value: string, manifest: Manifest) =>
  (/[={}]/.test(value) ? [value] : value.split(','))
    .filter(text => text && text[0] !== '{')
    .map(text => {
      const name = text.replace(/=.*/s, '');
      if (/^\.|^rollup-plugin-|[/@\\]/.test(name)) return toModule(name);
      const candidates = [`@rollup/plugin-${name}`, `rollup-plugin-${name}`, name];
      return toModule(candidates.find(id => manifest.allDependencies.has(id)) ?? candidates[0]);
    });

const args: Args = {
  alias: { plugin: ['p'] },
  config: true,
  // minimist has an issue with dots like in `--watch.onEnd` so we remap it
  args: (args: string[]) => args.map(arg => (arg.startsWith('--watch.onEnd') ? `--_exec${arg.slice(13)}` : arg)),
  fromArgs: ['_exec'],
  string: ['plugin', 'configPlugin'],
  resolveInputs: (parsed, { manifest }) =>
    [parsed.plugin, parsed.configPlugin]
      .flat()
      .flatMap(value => (value ? toPluginInputs(String(value), manifest) : [])),
};

const resolveFromAST: ResolveFromAST = program =>
  Array.from(collectPropertyValues(program, 'input'), id => toEntry(id, { production: true }));

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  config,
  args,
  resolveFromAST,
};

export default plugin;
