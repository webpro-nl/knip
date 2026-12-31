import type { Word } from 'unbash';
import parseArgs from '../../util/parse-args.ts';
import type { BinaryResolver, BinaryResolverOptions } from '../../types/config.ts';
import { isBinary, isDependency, toDependency } from '../../util/input.ts';
import { stripVersionFromSpecifier } from '../../util/modules.ts';
import { join } from '../../util/path.ts';
import { argsAfter, argsFrom, expandScript, toWordArgs } from '../util.ts';

// https://yarnpkg.com/cli

const commands = [
  'add',
  'bin',
  'cache',
  'config',
  'constraints',
  'dedupe',
  'dlx',
  'explain',
  'global',
  'info',
  'init',
  'install',
  'link',
  'pack',
  'patch-commit',
  'patch',
  'plugin',
  'publish',
  'rebuild',
  'remove',
  'search',
  'set',
  'stage',
  'unlink',
  'unplug',
  'up',
  'upgrade-interactive',
  'upgrade',
  'version',
  'why',
  'workspace',
  'workspaces',
];

const resolveDlx = (words: Word[], options: BinaryResolverOptions) => {
  const parsed = parseArgs(words, {
    boolean: ['quiet'],
    alias: { package: 'p', quiet: 'q' },
  });
  const packageSpecifier = parsed._[0];
  const specifier = packageSpecifier ? stripVersionFromSpecifier(packageSpecifier) : '';
  const packages = parsed.package && !parsed.yes ? [parsed.package].flat().map(stripVersionFromSpecifier) : [];
  const command = specifier ? options.fromArgs(toWordArgs(parsed._, words)) : [];
  return [...packages.map(id => toDependency(id)), ...command].map(id =>
    isDependency(id) || isBinary(id) ? Object.assign(id, { optional: true }) : id
  );
};

const parseOptions = {
  isStorePositions: true,
  boolean: ['binaries-only', 'inspect', 'inspect-brk', 'silent', 'top-level'],
  string: ['cwd'],
  alias: { 'binaries-only': 'B', silent: 's', 'top-level': 'T' },
  '--': true,
};

export const resolve: BinaryResolver = (_binary, words, options) => {
  const { manifest, fromArgs, cwd, rootCwd, getManifest } = options;
  const parsed = parseArgs(words, parseOptions);
  const [command, binary] = parsed._;

  if (!command && !binary) return [];

  const [commandIndex, binaryIndex] = parsed.positionalIndices!;
  const flags = parseArgs(words.slice(0, command === 'run' ? binaryIndex : commandIndex), parseOptions);
  const dir = flags['top-level'] ? rootCwd : flags.cwd ? join(cwd, flags.cwd) : undefined;
  const dirManifest = (dir && getManifest(dir)) || manifest;
  const _childArgs =
    parsed['--'] && parsed['--'].length > 0 ? fromArgs(argsAfter(words, '--'), { isForwardedArgs: true }) : [];

  if (command === 'run') {
    if (!flags['binaries-only'] && dirManifest.scriptNames.has(binary)) {
      const opts = dir ? { cwd: dir, manifest: dirManifest } : {};
      return expandScript(binary, argsAfter(words, binary), dirManifest.scripts, options, opts) ?? _childArgs;
    }
    const inputs = fromArgs(argsFrom(words, binary), flags.cwd ? { cwd: join(cwd, flags.cwd) } : {});
    for (const input of inputs) {
      if (!isBinary(input) || input.specifier !== binary) continue;
      input.optional = true;
      if (dir) input.dir = dir;
    }
    return inputs;
  }

  if (command === 'node') return fromArgs(words.slice(commandIndex));

  if (command === 'dlx') {
    const wordsForDlx = words.filter(word => word.value !== 'dlx');
    return resolveDlx(wordsForDlx, options);
  }

  if (dirManifest.scriptNames.has(command)) {
    const opts = dir ? { cwd: dir, manifest: dirManifest } : {};
    return expandScript(command, argsAfter(words, command), dirManifest.scripts, options, opts) ?? _childArgs;
  }
  if (commands.includes(command)) return _childArgs;

  const opts = dir ? { cwd: dir } : {};
  if (command === 'exec') {
    const rest = binary === undefined ? argsFrom(words, '--').slice(1) : argsFrom(words, binary);
    return rest.length === 1 ? fromArgs([rest[0].value], opts) : fromArgs(rest, opts);
  }
  const inputs = fromArgs(argsFrom(words, command), opts);
  if (dir) for (const input of inputs) input.dir ??= dir;
  return inputs;
};
