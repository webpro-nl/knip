import { cp, mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import type { TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dirname, join, toPosix } from '../src/path.ts';

export const resolve = (path: string) => toPosix(fileURLToPath(new URL(path, import.meta.url)));

export const copyFixture = async (path: string, prefix: string) => {
  const cwd = toPosix(await realpath(await mkdtemp(join(tmpdir(), prefix))));
  await cp(resolve(path), cwd, { recursive: true });
  return cwd;
};

export const createTree = async (t: TestContext, files: Record<string, string>) => {
  const root = toPosix(await realpath(await mkdtemp(join(tmpdir(), 'knip-glob-'))));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
  }
  return root;
};
