import type { Word } from 'unbash';
import parseArgs from '../../util/parse-args.ts';
import type { BinaryResolver } from '../../types/config.ts';
import { isConfig } from '../../util/input.ts';
import { toAbsolute } from '../../util/path.ts';
import { resolve as resolvePlugin } from '../plugins.ts';
import { toCommandBinary } from '../util.ts';

// https://github.com/voidzero-dev/vite-plus/blob/v1.11.1/packages/cli/binding/src/cli/resolver.rs
const tools = new Map([
  ['build', 'vite'],
  ['dev', 'vite'],
  ['fmt', 'oxfmt'],
  ['lint', 'oxlint'],
  ['preview', 'vite'],
  ['test', 'vitest'],
]);

const parseOptions = {
  isStorePositions: true,
  string: ['filter'],
  boolean: [
    'fail-if-no-match',
    'parallel',
    'recursive',
    'report-summary',
    'reverse',
    'shell-mode',
    'transitive',
    'workspace-root',
  ],
  alias: { filter: 'F', recursive: 'r', 'shell-mode': 'c', transitive: 't', 'workspace-root': 'w' },
};

const parseLeadingChdir = (words: Word[]): [dir: string | undefined, consumed: number] => {
  const first = words[0]?.value;
  if (first === '-C') return [words[1]?.value, 2];
  if (first?.startsWith('-C')) {
    const dir = first[2] === '=' ? first.slice(3) : first.slice(2);
    if (dir) return [dir, 1];
  }
  return [undefined, 0];
};

export const resolve: BinaryResolver = (_binary, _words, options) => {
  const binary = toCommandBinary(_binary, options);
  const [C, consumed] = parseLeadingChdir(_words);
  const words = _words.slice(consumed);

  if (!C && words[0]?.value === 'pack') {
    const [, ...inputs] = resolvePlugin('tsdown', words.slice(1), options);
    return [binary, ...inputs.filter(input => !isConfig(input))];
  }

  const tool = C ? undefined : tools.get(words[0]?.value);
  if (tool) {
    const [, ...inputs] = resolvePlugin(tool, words, options);
    return [binary, ...inputs];
  }

  const parsed = parseArgs(words, parseOptions);
  const [command] = parsed._;

  if (command !== 'exec') return [binary];

  const [execIndex, commandIndex] = parsed.positionalIndices!;
  if (commandIndex === undefined) return [binary];

  const execOptions = parseArgs(words.slice(execIndex + 1, commandIndex), parseOptions);
  if (execOptions.filter) return [binary];

  const dir = execOptions['workspace-root'] ? options.rootCwd : C ? toAbsolute(C, options.cwd) : undefined;
  const rest = words.slice(commandIndex);
  const script = rest.map(word => (execOptions['shell-mode'] ? word.value : word.text)).join(' ');
  const inputs = options.fromArgs([script], dir ? { cwd: dir } : {});
  if (dir) for (const input of inputs) input.dir ??= dir;
  return [binary, ...inputs];
};
