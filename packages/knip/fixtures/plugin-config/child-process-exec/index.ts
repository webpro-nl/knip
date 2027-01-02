import cp, { exec, execFile, execFileSync, execSync, fork, spawn, spawnSync } from 'node:child_process';
import * as childProcess from 'node:child_process';
import { execSync as runSync } from 'node:child_process';
import path from 'node:path';
import './tools/launch.js';

// exec/execSync: the first argument is a shell command string
exec('mango --ripe');
execSync('papaya');
execSync('kumquat && mandarin');

// spawn/execFile and their Sync variants: executable + literal args array
execFile('lychee', ['--peel']);
execFileSync('guava');
spawn('durian', ['--spike', 'on']);
spawnSync('rambutan');

// namespace, default and aliased imports
childProcess.exec('passionfruit');
cp.execSync('dragonfruit');
childProcess.spawn('jackfruit', ['--big']);
runSync('starfruit');

// inline path.join(__dirname, ...) stays an entry file
spawn(path.join(__dirname, 'scripts', 'worker.js'));
fork(path.join(__dirname, 'scripts', 'task.js'));

// --require/--import hooks and the positional file are entry files
execSync('node --require ./scripts/hook.js scripts/task.js');
execSync('node scripts/jobs/*.js');

// a script path as the command is an entry file; a missing one is unresolved
execSync('./scripts/run.js');
execSync('./scripts/missing.js');

// options objects and callbacks must never be parsed as inputs
execSync('lemon', { cwd: '/tmp', encoding: 'utf8' });
exec('lime', (_error, stdout) => stdout);
spawn('coconut', { stdio: 'inherit' });
spawn('peach', [], { cwd: '/tmp' });
execFile('plum', ['--cache'], { cwd: '/tmp' });
execFileSync('apricot', undefined, { cwd: '/tmp' });

// shell metacharacters inside literal args must not create phantom binaries
execFile('cherry', ['commit', '-m', 'ship it && phantomdeploy']);
spawn('grape', ['render', 'a | phantomgrep']);

const target = 'prod';
execSync(`fig deploy --target=${target}`);
exec(`melon ${target} --watch`);
const bin = 'watermelon';
execSync(`${bin} phantomserve`);

// a plugin binary with a dynamic --config value must not drop the file's other inputs
const config = 'lingui.config.ts';
spawnSync('lingui', ['extract', '--config', config]);

// a literal after a dynamic arg must not take its position
const entry = path.join(import.meta.dirname, 'scripts', 'run.js');
spawnSync('bun', [entry, 'phantomtarget']);

// nor may a literal after an arg with unsafe characters
spawn('bunx', ['--package', 'kiwano@^1', 'phantomrange']);

// a file after a spread, a dynamic flag value or an unsafe arg is still an entry file
spawn('node', [...process.execArgv, 'scripts/after-spread.js']);
spawn('node', ['--env-file', target, 'scripts/after-value.js']);
spawn('node', ['--title', 'my app', 'scripts/after-unsafe.js']);

// process.execPath is the node executable
spawn(process.execPath, ['--import', './scripts/exec-path-hook.js', 'scripts/exec-path.js']);

// execPath of another object is not
const runner = { execPath: 'echo' };
spawn(runner.execPath, ['--import', 'other-hook']);

// not referenced: dynamic command, and a non-child_process `.exec`
const dynamic = 'kiwi';
execSync(dynamic);
const re = /apple/;
re.exec('banana');
