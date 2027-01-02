import { spawnSync } from 'node:child_process';

// paths in a child process resolve from the working directory, not from this file
spawnSync(process.execPath, ['--import', './scripts/launch-hook.js', 'scripts/launched.js']);
