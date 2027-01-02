import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from '../../src/index.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugin-config/child-process-exec');

test('Reference binaries and entry files in node:child_process calls', async () => {
  const options = await createOptions({ cwd });
  const { counters, issues } = await main(options);

  const binaries = issues.binaries['index.ts'];

  // exec/execSync: the argument is a shell command string (operators are real commands)
  assert(binaries.mango);
  assert(binaries.papaya);
  assert(binaries.kumquat);
  assert(binaries.mandarin);

  // spawn/execFile/spawnSync/execFileSync: executable + literal args array
  assert(binaries.lychee);
  assert(binaries.guava);
  assert(binaries.durian);
  assert(binaries.rambutan);

  // namespace, default and aliased imports
  assert(binaries.passionfruit);
  assert(binaries.dragonfruit);
  assert(binaries.jackfruit);
  assert(binaries.starfruit);

  // options objects and callbacks are ignored; the executable is still referenced
  assert(binaries.lemon);
  assert(binaries.lime);
  assert(binaries.coconut);
  assert(binaries.peach);
  assert(binaries.plum);
  assert(binaries.apricot);

  // executable referenced, but a shell metacharacter in a literal arg yields no phantom binary
  assert(binaries.cherry);
  assert(binaries.grape);
  assert(!binaries.phantomdeploy);
  assert(!binaries.phantomgrep);

  assert(binaries.fig);
  assert(binaries.melon);
  assert(!binaries.phantomserve);

  // a plugin binary with a dynamic --config value is still referenced
  assert(binaries.lingui);

  // a literal after a dynamic arg is not referenced as a binary
  assert(!binaries.phantomtarget);

  // nor is a literal after an arg with unsafe characters
  assert(!issues.unlisted['index.ts']?.phantomrange);

  // a file after a spread, a dynamic flag value or an unsafe arg is still an entry file
  assert(!('scripts/after-spread.js' in issues.files));
  assert(!('scripts/after-value.js' in issues.files));
  assert(!('scripts/after-unsafe.js' in issues.files));

  // process.execPath is the node executable, so its hook and file are entry files
  assert(!('scripts/exec-path-hook.js' in issues.files));
  assert(!('scripts/exec-path.js' in issues.files));

  // paths resolve from the working directory if not found next to the file that starts the process
  assert(!issues.unresolved['tools/launch.js']);
  assert(!('scripts/launch-hook.js' in issues.files));
  assert(!('scripts/launched.js' in issues.files));

  // execPath of another object is not the node executable
  assert(!issues.unresolved['index.ts']['other-hook']);

  // dynamic command and a non-child_process `.exec` are not referenced
  assert(!binaries.kiwi);
  assert(!binaries.banana);

  assert.equal(Object.keys(binaries).length, 23);

  // a script path as the command is an entry file; a missing one is unresolved
  assert(issues.unresolved['index.ts']['./scripts/missing.js']);

  assert.deepEqual(counters, {
    ...baseCounters,
    binaries: 23,
    unresolved: 1,
    processed: 14,
    total: 14,
  });
});

test('Reference binaries and entry files in node:child_process calls (production)', async () => {
  const options = await createOptions({ cwd, isProduction: true });
  const { counters, issues } = await main(options);

  // the --require hook of a script in a production file is a production entry file
  assert(!('scripts/hook.js' in issues.files));

  assert.deepEqual(counters, {
    ...baseCounters,
    binaries: 23,
    unresolved: 1,
    processed: 14,
    total: 14,
  });
});
