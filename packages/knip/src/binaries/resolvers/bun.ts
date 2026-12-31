import type { Word } from 'unbash';
import parseArgs from '../../util/parse-args.ts';
import type { BinaryResolver } from '../../types/config.ts';
import { toAlias, toBinary, toEntry, toEntryPath, toModule } from '../../util/input.ts';
import { isAbsolute, join } from '../../util/path.ts';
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

  if (command === 'x') {
    const wordsForX = words.filter(word => word.value !== 'x');
    return [binary, ...resolveX(wordsForX, options)];
  }

  const { manifest, cwd, fromArgs } = options;

  if (command === 'run' && manifest.scriptNames.has(script)) {
    return [binary, ...(expandScript(script, argsAfter(words, script), manifest.scripts, options) ?? [])];
  }
  if (command !== 'build' && command !== 'test' && manifest.scriptNames.has(command)) {
    return [binary, ...(expandScript(command, argsAfter(words, command), manifest.scripts, options) ?? [])];
  }
  if (command === 'build') {
    // https://bun.com/docs/bundler#entrypoints
    const dir = parsed.cwd ? join(cwd, parsed.cwd) : cwd;
    const ids = parsed._.slice(1);
    const inputs = [binary];
    for (const id of ids) inputs.push(toEntry(id, { dir, production: true, allowIncludeExports: true }));
    // https://bun.com/docs/bundler/html-static
    if (ids.some(id => id.endsWith('.html'))) inputs.push(toAlias('/*', ['./*'], { dir }));
    return inputs;
  }
  if (command === 'test') {
    const [, ...inputs] = resolvePlugin('bun', words.slice(parsed.positionalIndices![0] + 1), options);
    inputs.push(...toPreloads(words.slice(0, parsed.positionalIndices![0])));
    if (parsed.cwd) for (const input of inputs) input.dir ??= join(cwd, parsed.cwd);
    return [binary, ...inputs];
  }
  if (command !== 'run' && commands.has(command)) return [binary];

  const filePath = command === 'run' ? script : command;
  if (!filePath) return [binary];
  const _cwd = parsed.cwd ? join(cwd, parsed.cwd) : cwd;
  const resolved = _resolveSync(isAbsolute(filePath) ? filePath : join(_cwd, filePath), _cwd);
  const dir = parsed.cwd ? join(cwd, parsed.cwd) : undefined;
  if (resolved) {
    const preloads = toPreloads(words.slice(0, parsed.positionalIndices![command === 'run' ? 1 : 0]), dir);
    return [binary, toEntryPath(resolved, { optional: true }), ...preloads];
  }

  const opts = dir ? { cwd: dir } : {};
  if (command !== 'run') return [binary, ...fromArgs(dir ? words : words.slice(parsed.positionalIndices![0]), opts)];

  const input = toBinary(filePath, { optional: true });
  if (dir) input.dir = dir;
  return [binary, input];
};
