import type { Word } from 'unbash';
import parseArgs from '../../util/parse-args.ts';
import type { BinaryResolver } from '../../types/config.ts';
import { type Input, toAlias, toBinary, toConfig, toEntry, toEntryPath, toModule } from '../../util/input.ts';
import { join, toAbsolute } from '../../util/path.ts';
import { _resolveSync } from '../../util/resolve.ts';
import { resolve as resolvePlugin } from '../plugins.ts';
import { argsAfter, expandScript, toCommandBinary } from '../util.ts';
import { resolveX } from './bunx.ts';

const commands = new Set([
  'add',
  'audit',
  'auth',
  'build',
  'c',
  'check',
  'ci',
  'cloud',
  'completions',
  'config',
  'create',
  'dedupe',
  'deploy',
  'discord',
  'exec',
  'feedback',
  'fmt',
  'fuzzilli',
  'getcompletes',
  'help',
  'i',
  'info',
  'init',
  'install',
  'link',
  'lint',
  'list',
  'login',
  'logout',
  'outdated',
  'patch',
  'patch-commit',
  'pm',
  'prune',
  'publish',
  'r',
  'remove',
  'repl',
  'rm',
  'run',
  'test',
  'unlink',
  'uninstall',
  'update',
  'upgrade',
  'use',
  'whoami',
  'why',
  'x',
]);

const toPreloads = (words: Word[], dir?: string) => {
  const { preload } = parseArgs(words, { string: ['preload'], alias: { preload: ['r', 'require', 'import'] } });
  const inputs = [];
  for (const specifier of [preload ?? []].flat()) inputs.push(toModule(specifier, dir ? { dir } : {}));
  return inputs;
};

export const resolve: BinaryResolver = (_binary, words, options) => {
  const binary = toCommandBinary(_binary, options);
  const parsed = parseArgs(words, {
    string: ['cwd'],
    boolean: [
      'bun',
      'bytecode',
      'compile',
      'development',
      'hot',
      'if-present',
      'minify',
      'production',
      'silent',
      'smol',
      'sourcemap',
      'splitting',
      'watch',
    ],
    alias: { bun: 'b' },
    isStorePositions: true,
  });
  const [command, script] = parsed._;
  const [commandIndex, scriptIndex] = parsed.positionalIndices!;
  const name = command === 'run' ? script : command;
  if (!name) return [binary];

  const index = command === 'run' ? scriptIndex : commandIndex;
  const flags =
    parsed.cwd && command !== 'build' && command !== 'test'
      ? parseArgs(words.slice(0, index), { string: ['cwd'] })
      : parsed;
  const dir = flags.cwd ? toAbsolute(flags.cwd, options.cwd) : undefined;
  const cwd = dir ?? options.cwd;
  const withBinary = (inputs: Input[]) => {
    if (dir) for (const input of inputs) input.dir ??= dir;
    return [binary, ...inputs];
  };

  if (command === 'build') {
    // https://bun.com/docs/bundler#entrypoints
    const ids = parsed._.slice(1);
    const inputs = [binary];
    for (const id of ids) inputs.push(toEntry(id, { dir: cwd, production: true, allowIncludeExports: true }));
    // https://bun.com/docs/bundler/html-static
    if (ids.some(id => id.endsWith('.html'))) inputs.push(toAlias('/*', ['./*'], { dir: cwd }));
    return inputs;
  }
  if (command === 'test') {
    const [, ...inputs] = resolvePlugin('bun', words.slice(commandIndex + 1), options);
    inputs.push(...toPreloads(words.slice(0, commandIndex)));
    return withBinary(inputs);
  }

  const manifest = (dir && options.getManifest(dir)) || options.manifest;
  const manifestDir = dir && options.getManifest(dir) ? dir : (options.manifestDir ?? options.cwd);
  const opts = dir ? { cwd: dir, manifest } : {};
  if (command === 'x') return [binary, ...resolveX(words.slice(commandIndex + 1), options)];
  const separator = words.findIndex(word => word.value === '--');
  const noScript =
    command === 'check' &&
    (separator === -1 ? words : words.slice(0, separator)).some(word => word.value === '--no-script');
  const active = options.activeScript;
  const ownCheckScript = command === 'check' && active?.name === 'check' && active.dir === manifestDir;
  if (manifest.scriptNames.has(name) && !noScript && !ownCheckScript) {
    const args = argsAfter(words.slice(index), name);
    return withBinary(expandScript(name, args, manifest.scripts, options, opts) ?? []);
  }
  if (command === 'check') {
    const { project } = parseArgs(words.slice(commandIndex + 1), { string: ['project'], alias: { project: 'p' } });
    const id = [project].flat().at(-1);
    if (!id) return withBinary([]);
    const checkCwd = [parsed.cwd].flat().at(-1);
    return withBinary([
      toConfig('typescript', id.endsWith('.json') ? id : join(id, 'tsconfig.json'), {
        dir: checkCwd ? toAbsolute(checkCwd, options.cwd) : cwd,
      }),
    ]);
  }
  if (command !== 'run' && commands.has(command)) return [binary];

  const resolved = _resolveSync(toAbsolute(name, cwd), cwd);
  if (resolved) {
    const preloads = toPreloads(words.slice(0, index), dir);
    return [binary, toEntryPath(resolved, { optional: true }), ...preloads];
  }

  if (command !== 'run') return withBinary(options.fromArgs(words.slice(commandIndex), opts));
  return withBinary([toBinary(name, { optional: true })]);
};
