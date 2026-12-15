import assert from 'node:assert/strict';
import test from 'node:test';
import type { ConfigurationChief, Workspace } from '../../src/ConfigurationChief.ts';
import { getModuleSourcePathHandler, toSourceMappedSpecifiers } from '../../src/util/to-source-path.ts';
import { join } from '../../src/util/path.ts';
import { resolve } from '../helpers/resolve.ts';
const cwd = resolve('fixtures/resolution/jsx-dist-source-map');
const srcDir = join(cwd, 'src');
const outDir = join(cwd, 'dist');
const workspace = { outDirMaps: [{ srcDir, outDir }] } as Workspace;
const chief = { cwd, findWorkspaceByFilePath: () => workspace } as unknown as ConfigurationChief;
test('Map JSX output paths back to TSX source files', () => {
  const distPath = join(outDir, 'index.jsx');
  const toSourceFilePath = getModuleSourcePathHandler(chief);
  assert.equal(toSourceFilePath(distPath, ['.ts']), undefined);
  assert.equal(toSourceFilePath(distPath), join(srcDir, 'index.tsx'));
  assert.deepEqual(toSourceMappedSpecifiers(workspace, distPath), [
    join(srcDir, 'index.{js,mjs,cjs,jsx,ts,tsx,mts,cts}'),
  ]);
});

test('Keep in-place source mapping inside its source directory', () => {
  const workspace = { outDirMaps: [{ srcDir, outDir: srcDir }] } as Workspace;
  const chief = { cwd, findWorkspaceByFilePath: () => workspace } as unknown as ConfigurationChief;
  const toSourceFilePath = getModuleSourcePathHandler(chief);
  assert.equal(toSourceFilePath(join(cwd, 'bin/index.jsx')), undefined);
  assert.equal(toSourceFilePath(join(srcDir, 'index.jsx')), join(srcDir, 'index.tsx'));
});

test('Keep in-place source mapping from replacing a JavaScript file that exists', () => {
  const workspace = { outDirMaps: [{ srcDir: outDir, outDir }] } as Workspace;
  const chief = { cwd, findWorkspaceByFilePath: () => workspace } as unknown as ConfigurationChief;
  const toSourceFilePath = getModuleSourcePathHandler(chief);
  assert.equal(toSourceFilePath(join(outDir, 'index.jsx')), undefined);
  assert.equal(toSourceFilePath(join(outDir, 'index.d.ts')), join(outDir, 'index.js'));
});
