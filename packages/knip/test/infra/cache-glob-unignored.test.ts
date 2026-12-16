import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { join } from '../../src/util/path.ts';
import { exec } from '../helpers/exec.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/infra/cache-glob-unignored');

for (const [file, rule] of [
  ['generated/.gitignore', 'pear.ts'],
  ['.git/info/exclude', '/generated/pear.ts'],
]) {
  test(`Cached globs pick up edits to ignore rules and a newly created ${file}`, () => {
    const cacheLocation = mkdtempSync(join(tmpdir(), 'knip-cache-'));
    const fixtureCopy = mkdtempSync(join(tmpdir(), 'knip-fixture-'));
    cpSync(cwd, fixtureCopy, { recursive: true });
    const gitignore = join(fixtureCopy, '.gitignore');
    mkdirSync(join(fixtureCopy, '.git/info'), { recursive: true });

    try {
      const command = `knip --no-progress --files --cache --cache-location ${cacheLocation}`;

      const cold = exec(command, { cwd: fixtureCopy });
      assert.equal(cold.stdout, '');
      assert.equal(cold.status, 0);

      writeFileSync(gitignore, '\n');
      const warm = exec(command, { cwd: fixtureCopy });
      assert.match(warm.stdout, /generated\/pear\.ts/);
      assert.equal(warm.status, 1);

      writeFileSync(join(fixtureCopy, file), rule);
      const updated = exec(command, { cwd: fixtureCopy });
      assert.equal(updated.stdout, '');
      assert.equal(updated.status, 0);
    } finally {
      rmSync(cacheLocation, { recursive: true, force: true });
      rmSync(fixtureCopy, { recursive: true, force: true });
    }
  });
}
