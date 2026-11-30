import type { Args } from '../../types/args.ts';
import type { IsPluginEnabled, Plugin, RegisterVisitors } from '../../types/config.ts';
import { toModule } from '../../util/input.ts';
import { hasDependency } from '../../util/plugin.ts';
import { createZxVisitor } from './visitors/zx.ts';

// https://google.github.io/zx/

const title = 'zx';

const enablers = ['zx'];

const isEnabled: IsPluginEnabled = ({ dependencies }) => hasDependency(dependencies, enablers);

const registerVisitors: RegisterVisitors = ({ ctx, registerVisitor }) => {
  registerVisitor(createZxVisitor(ctx));
};

const args = {
  string: ['eval'],
  boolean: ['experimental', 'help', 'install', 'repl', 'version'],
  alias: { eval: ['e'], help: ['h'], install: ['i'], version: ['v'] },
  stopEarly: true,
  args: argv => argv.filter((arg, i) => arg !== 'false' || (argv[i - 1] !== '--install' && argv[i - 1] !== '-i')),
  resolveInputs: parsed =>
    parsed.repl || parsed.eval || parsed.help || parsed.version ? [] : parsed._.slice(0, 1).map(id => toModule(id)),
} satisfies Args;

const plugin: Plugin = {
  title,
  enablers,
  isEnabled,
  registerVisitors,
  args,
};

export default plugin;
