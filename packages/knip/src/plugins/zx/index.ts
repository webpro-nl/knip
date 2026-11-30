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

const alias = { eval: ['e'], help: ['h'], install: ['i'], version: ['v'] };

const boolean = ['experimental', 'help', 'install', 'quiet', 'repl', 'verbose', 'version'];

const booleanFlags = new Set([
  '--experimental',
  '-h',
  '--help',
  '-i',
  '--install',
  '--quiet',
  '--repl',
  '--verbose',
  '-v',
  '--version',
]);

const isBooleanValue = (value: string | undefined) => value === 'true' || value === 'false';

const toArgs = (args: string[]) => {
  const values: string[] = [];
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (booleanFlags.has(arg) && isBooleanValue(args[index + 1])) values.push(`${arg}=${args[++index]}`);
    else values.push(arg);
  }
  return values;
};

const args = {
  string: ['cwd', 'env', 'env-file', 'eval', 'ext', 'postfix', 'prefix', 'registry', 'shell'],
  boolean,
  alias,
  stopEarly: true,
  args: toArgs,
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
