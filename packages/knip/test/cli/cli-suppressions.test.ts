import assert from 'node:assert/strict';
import { appendFile, copyFile, readFile, writeFile } from 'node:fs/promises';
import test from 'node:test';
import { join } from '../../src/util/path.ts';
import type { Suppressions } from '../../src/types/suppressions.ts';
import { copyFixture } from '../helpers/copy-fixture.ts';
import { exec } from '../helpers/exec.ts';

const FILE = '.knip-suppressions.json';

const write = (cwd: string, suppressions: Suppressions['suppressions'], file = FILE) =>
  writeFile(join(cwd, file), JSON.stringify({ version: 1, suppressions }, null, 2));

const read = (cwd: string, file = FILE) => readFile(join(cwd, file), 'utf8');

for (const writeFlag of ['--suppress-all', '--prune-suppressions']) {
  test(`${writeFlag} rejects fix options before changing any files`, async () => {
    const cwd = await copyFixture('fixtures/suppressions');
    await write(cwd, { 'deleted.ts': { files: { 'deleted.ts': {} } } });
    const baseline = await read(cwd);
    const source = await read(cwd, 'module.ts');
    const manifest = await read(cwd, 'package.json');
    const unused = await read(cwd, 'unused.ts');

    for (const fixArgs of [['--fix'], ['--fix-type', 'exports'], ['--allow-remove-files']]) {
      const { status, stderr } = exec([...fixArgs, writeFlag, '--no-exit-code'], { cwd });
      assert.equal(status, 2);
      assert.equal(
        stderr,
        `ERROR: Cannot combine ${fixArgs[0]} with ${writeFlag}. Run fixes first, then run Knip with ${writeFlag}.`
      );
      assert.equal(await read(cwd), baseline);
      assert.equal(await read(cwd, 'module.ts'), source);
      assert.equal(await read(cwd, 'package.json'), manifest);
      assert.equal(await read(cwd, 'unused.ts'), unused);
    }
    assert.equal(exec(['--format', writeFlag], { cwd }).status, 0);
  });
}

test('Default, production and strict mode manage separate suppressions files', async () => {
  const cwd = await copyFixture('fixtures/suppressions');
  const productionFile = '.knip-suppressions.production.json';
  const strictFile = '.knip-suppressions.strict.json';
  const initial = await read(cwd);

  assert.equal(
    exec('knip --strict --suppress-all', { cwd }).stdout,
    'Suppressions written to .knip-suppressions.strict.json'
  );
  const strict = await read(cwd, strictFile);
  assert.equal(exec('knip --strict --check-suppressions', { cwd }).status, 0);

  await write(cwd, { 'deleted.ts': { files: { 'deleted.ts': {} } } }, productionFile);
  assert.equal(exec('knip --production --check-suppressions', { cwd }).status, 1);
  assert.equal(
    exec('knip --production --prune-suppressions', { cwd }).stdout,
    'Pruned 1 suppression from .knip-suppressions.production.json'
  );
  assert.equal(
    exec('knip --production --suppress-all', { cwd }).stdout,
    'Suppressions written to .knip-suppressions.production.json'
  );
  assert.equal(exec('knip --production --check-suppressions', { cwd }).status, 0);
  assert.equal(exec('knip --check-suppressions', { cwd }).status, 0);
  assert.equal(await read(cwd, strictFile), strict);
  assert.equal(await read(cwd), initial);
});

test('An explicit location overrides the default file in every mode', async () => {
  const cwd = await copyFixture('fixtures/re-exports/aliased-ns');
  for (const mode of [[], ['--production'], ['--strict']]) {
    const args = [...mode, '--suppressions-location', 'shared.json'];
    assert.equal(exec([...args, '--suppress-all'], { cwd }).stdout, 'Suppressions written to shared.json');
    assert.equal(exec([...args, '--check-suppressions'], { cwd }).status, 0);
  }
});

test('A relative suppressions location is printed as supplied', async () => {
  const cwd = await copyFixture('fixtures/re-exports/aliased-ns');
  const args = ['--suppressions-location', './custom.json'];

  assert.equal(exec([...args, '--suppress-all'], { cwd }).stdout, 'Suppressions written to ./custom.json');
  assert.equal(exec([...args, '--check-suppressions'], { cwd }).status, 0);
  assert.equal(exec([...args, '--prune-suppressions'], { cwd }).stdout, 'Pruned 0 suppressions from ./custom.json');
});

test('An absolute suppressions location is used for reads and writes', async () => {
  const cwd = await copyFixture('fixtures/re-exports/aliased-ns');
  const file = join(cwd, 'custom.json');
  const args = ['--suppressions-location', file];

  assert.equal(exec([...args, '--suppress-all'], { cwd }).status, 0);
  assert.match(await readFile(file, 'utf8'), /"2-second\.ts"/);
  assert.equal(exec([...args, '--check-suppressions'], { cwd }).status, 0);
});

test('Unresolved plugin files stay suppressed after moving the checkout', async () => {
  const cwd = await copyFixture('fixtures/plugins/jest');
  const moved = await copyFixture('fixtures/plugins/jest');
  const file = 'node_modules/baseline.json';
  const args = ['--include', 'unresolved', '--suppressions-location', file];
  assert.equal(exec([...args, '--suppress-all'], { cwd }).status, 0);

  const before = await read(cwd, file);
  const entries = JSON.parse(before).suppressions['jest.config.js'].unresolved;
  assert.deepEqual(entries['file:./__mocks__/fileMock.js'], {});
  assert.deepEqual(entries['identity-obj-proxy'], {});
  await copyFile(join(cwd, file), join(moved, file));
  assert.equal(exec([...args, '--check-suppressions'], { cwd: moved }).status, 0);
  assert.equal(exec([...args, '--suppress-all'], { cwd: moved }).status, 0);
  assert.equal(await read(moved, file), before);
});

test('A config load error leaves the suppression file intact in write modes', async () => {
  const cwd = await copyFixture('fixtures/plugin-config/load-error-only');
  await write(cwd, { 'old.ts': { files: { 'old.ts': {} } } });
  const before = await read(cwd);

  for (const flag of ['--suppress-all', '--prune-suppressions']) {
    const { status, stderr } = exec(['--no-exit-code', flag], { cwd });
    assert.equal(status, 2);
    assert.match(stderr, /Error loading vite\.config\.ts/);
    assert.equal(await read(cwd), before);
  }
});

for (const [label, contents, flag] of [
  ['truncated JSON', '{"version":', '--check-suppressions'],
  ['an empty file', '', '--suppress-all'],
  ['a merge conflict', '{\n<<<<<<< HEAD\n=======\n>>>>>>> topic\n}', '--prune-suppressions'],
]) {
  test(`Report ${label} in a suppressions file as bad input`, async () => {
    const cwd = await copyFixture('fixtures/suppressions');
    await writeFile(join(cwd, 'custom.json'), contents);

    const { status, stderr } = exec([flag, '--suppressions-location', './custom.json', '--no-exit-code'], { cwd });
    assert.equal(status, 2);
    assert.match(stderr, /^ERROR: Error parsing suppressions file \.\/custom\.json$/m);
    assert.match(stderr, /Reason: .+/);
    assert.doesNotMatch(stderr, /^\s*at /m);
    assert.equal(await read(cwd, 'custom.json'), contents);
  });
}

for (const [contents, flag] of [
  ['{}', '--check-suppressions'],
  ['{"lib.js":{"no-unused":{"count":2}}}', '--suppress-all'],
  ['null', '--prune-suppressions'],
  ['[]', '--check-suppressions'],
  ['{"version":1}', '--check-suppressions'],
  ['{"version":1,"suppressions":null}', '--prune-suppressions'],
  ['{"version":1,"suppressions":[]}', '--suppress-all'],
  ['{"version":"1","suppressions":{}}', '--check-suppressions'],
]) {
  test(`Reject the invalid suppressions file ${contents}`, async () => {
    const cwd = await copyFixture('fixtures/suppressions');
    await writeFile(join(cwd, 'custom.json'), contents);

    const { status, stderr } = exec([flag, '--suppressions-location', './custom.json'], { cwd });
    assert.equal(status, 2);
    assert.equal(
      stderr,
      'ERROR: Invalid suppressions file ./custom.json. Expected an object with version 1 and a suppressions object.'
    );
    assert.equal(await read(cwd, 'custom.json'), contents);
  });
}

test('Report the unsupported suppressions version before writing', async () => {
  const cwd = await copyFixture('fixtures/suppressions');
  const contents = '{"version":2,"suppressions":{}}';
  await writeFile(join(cwd, FILE), contents);

  const { status, stderr } = exec('knip --suppress-all', { cwd });
  assert.equal(status, 2);
  assert.equal(
    stderr,
    'ERROR: Invalid suppressions file .knip-suppressions.json. Unsupported version 2. Expected version 1.'
  );
  assert.equal(await read(cwd), contents);
});

test('--check-suppressions does not write, and reports issues before failing', async () => {
  const cwd = await copyFixture('fixtures/suppressions');
  await write(cwd, {
    'module.ts': { exports: { unusedExport: {}, ghostThatNoLongerExists: {} } },
  });
  const before = await read(cwd);

  const { stdout, stderr, status } = exec('knip --check-suppressions', { cwd });

  assert.equal(await read(cwd), before);
  assert.match(stdout, /anotherUnused/);
  assert.match(stdout, /unused-pkg/);
  assert.match(stderr, /1 suppression no longer applies/);
  assert.equal(status, 1);
});

test('--check-suppressions exits zero when the file is up to date', async () => {
  const cwd = await copyFixture('fixtures/suppressions');
  const before = await read(cwd);

  const { status } = exec('knip --check-suppressions', { cwd });

  assert.equal(await read(cwd), before);
  assert.equal(status, 0);
});

const stale = {
  'module.ts': { exports: { unusedExport: {}, anotherUnused: {}, ghostThatNoLongerExists: {} } },
  'package.json': { dependencies: { 'unused-pkg': {}, 'used-pkg': {} } },
  'unused.ts': { files: { 'unused.ts': {} } },
};

test('Regular run never writes the suppressions file', async () => {
  const cwd = await copyFixture('fixtures/suppressions');
  await write(cwd, stale);
  const before = await read(cwd);

  const { stderr, status } = exec('knip', { cwd });

  assert.equal(await read(cwd), before);
  assert.match(stderr, /1 suppression no longer applies/);
  assert.match(stderr, /--prune-suppressions/);
  assert.equal(status, 0);
});

test('--prune-suppressions removes entries that no longer apply', async () => {
  const cwd = await copyFixture('fixtures/suppressions');
  await write(cwd, stale);

  const { stdout, status } = exec('knip --prune-suppressions', { cwd });

  const after: Suppressions = JSON.parse(await read(cwd));
  assert(after.suppressions['module.ts']?.exports?.['unusedExport']);
  assert(!after.suppressions['module.ts']?.exports?.['ghostThatNoLongerExists']);
  assert.match(stdout, /Pruned 1 suppression/);
  assert.equal(status, 0);
});

test('--prune-suppressions leaves an up-to-date file byte-identical', async () => {
  const cwd = await copyFixture('fixtures/suppressions');
  const before = await read(cwd);

  exec('knip --prune-suppressions', { cwd });

  assert.equal(await read(cwd), before);
});

test('--prune-suppressions drops an existing empty file entry', async () => {
  const cwd = await copyFixture('fixtures/suppressions');
  await write(cwd, { 'package.json': {} });

  assert.equal(exec('knip --prune-suppressions', { cwd }).status, 0);
  assert.deepEqual(JSON.parse(await read(cwd)).suppressions, {});
});

for (const fixture of ['ignore/patterns-monorepo', 'ignore/dependencies-binaries']) {
  test(`Repeated --suppress-all omits empty file entries in ${fixture}`, async () => {
    const cwd = await copyFixture(`fixtures/${fixture}`);
    const args = ['--suppress-all', '--include', 'dependencies,unlisted'];
    assert.equal(exec(args, { cwd }).status, 0);
    const first = await read(cwd);
    assert.deepEqual(JSON.parse(first).suppressions, {});
    assert.equal(exec(args, { cwd }).status, 0);
    assert.equal(await read(cwd), first);
  });
}

test('Workspace-scoped run leaves other workspaces suppressions intact', async () => {
  const cwd = await copyFixture('fixtures/suppressions-workspaces');
  await write(cwd, {
    'workspace-a/module.ts': { exports: { unusedA: {} } },
    'workspace-b/module.ts': { exports: { unusedB: {} } },
  });

  exec('knip --prune-suppressions -W workspace-a', { cwd });

  const after: Suppressions = JSON.parse(await read(cwd));
  assert(after.suppressions['workspace-a/module.ts']?.exports?.['unusedA']);
  assert(after.suppressions['workspace-b/module.ts']?.exports?.['unusedB']);
});

test('Workspace-scoped run still prunes within its own workspace', async () => {
  const cwd = await copyFixture('fixtures/suppressions-workspaces');
  await write(cwd, {
    'workspace-a/module.ts': { exports: { unusedA: {}, ghostThatNoLongerExists: {} } },
    'workspace-b/module.ts': { exports: { unusedB: {} } },
  });

  exec('knip --prune-suppressions -W workspace-a', { cwd });

  const after: Suppressions = JSON.parse(await read(cwd));
  assert(after.suppressions['workspace-a/module.ts']?.exports?.['unusedA']);
  assert(!after.suppressions['workspace-a/module.ts']?.exports?.['ghostThatNoLongerExists']);
  assert(after.suppressions['workspace-b/module.ts']?.exports?.['unusedB']);
});

test('Issue-type-scoped run leaves other issue types suppressions intact', async () => {
  const cwd = await copyFixture('fixtures/suppressions');
  const before = await read(cwd);

  exec('knip --prune-suppressions --exports', { cwd });

  assert.equal(await read(cwd), before);
});

test('Issue-type-scoped run still prunes within its own issue type', async () => {
  const cwd = await copyFixture('fixtures/suppressions');
  await write(cwd, {
    'module.ts': { exports: { unusedExport: {}, anotherUnused: {}, ghostThatNoLongerExists: {} } },
    'package.json': { dependencies: { 'unused-pkg': {}, 'used-pkg': {} } },
    'unused.ts': { files: { 'unused.ts': {} } },
  });

  exec('knip --prune-suppressions --exports', { cwd });

  const after: Suppressions = JSON.parse(await read(cwd));
  assert(!after.suppressions['module.ts']?.exports?.['ghostThatNoLongerExists']);
  assert(after.suppressions['module.ts']?.exports?.['unusedExport']);
  assert(after.suppressions['package.json']?.dependencies?.['unused-pkg']);
  assert(after.suppressions['unused.ts']?.files?.['unused.ts']);
});

test('Config-scoped run leaves the other config suppressions intact', async () => {
  const cwd = await copyFixture('fixtures/suppressions-configs');
  await write(cwd, {
    'client/renderer.ts': { exports: { unusedRenderHook: {} } },
    'server/listener.ts': { exports: { unusedListenHook: {} } },
  });

  exec('knip --prune-suppressions -c knip.client.json', { cwd });

  const after: Suppressions = JSON.parse(await read(cwd));
  assert(after.suppressions['client/renderer.ts']?.exports?.['unusedRenderHook']);
  assert(after.suppressions['server/listener.ts']?.exports?.['unusedListenHook']);
});

test('Config-scoped run still prunes within its own config', async () => {
  const cwd = await copyFixture('fixtures/suppressions-configs');
  await write(cwd, {
    'client/renderer.ts': { exports: { unusedRenderHook: {}, ghostThatNoLongerExists: {} } },
    'server/listener.ts': { exports: { unusedListenHook: {} } },
  });

  exec('knip --prune-suppressions -c knip.client.json', { cwd });

  const after: Suppressions = JSON.parse(await read(cwd));
  assert(after.suppressions['client/renderer.ts']?.exports?.['unusedRenderHook']);
  assert(!after.suppressions['client/renderer.ts']?.exports?.['ghostThatNoLongerExists']);
  assert(after.suppressions['server/listener.ts']?.exports?.['unusedListenHook']);
});

test('Full prune removes entries for files that no longer exist', async () => {
  const cwd = await copyFixture('fixtures/suppressions');
  await write(cwd, {
    'module.ts': { exports: { unusedExport: {}, anotherUnused: {} } },
    'package.json': { dependencies: { 'unused-pkg': {}, 'used-pkg': {} } },
    'unused.ts': { files: { 'unused.ts': {} } },
    'deleted-file.ts': { exports: { gone: {} } },
  });

  exec('knip --prune-suppressions', { cwd });

  const after: Suppressions = JSON.parse(await read(cwd));
  assert(!after.suppressions['deleted-file.ts']);
  assert(after.suppressions['module.ts']?.exports?.['unusedExport']);
  assert(after.suppressions['package.json']?.dependencies?.['unused-pkg']);
});

test('Full prune removes dependency entries that no longer apply', async () => {
  const cwd = await copyFixture('fixtures/suppressions');
  await write(cwd, {
    'module.ts': { exports: { unusedExport: {}, anotherUnused: {} } },
    'package.json': { dependencies: { 'unused-pkg': {}, 'used-pkg': {}, 'never-listed-pkg': {} } },
    'unused.ts': { files: { 'unused.ts': {} } },
  });

  exec('knip --prune-suppressions', { cwd });

  const after: Suppressions = JSON.parse(await read(cwd));
  assert(after.suppressions['package.json']?.dependencies?.['unused-pkg']);
  assert(!after.suppressions['package.json']?.dependencies?.['never-listed-pkg']);
});

test('--suppress-all converges a conflicted file in one run', async () => {
  const cwd = await copyFixture('fixtures/suppressions');
  await write(cwd, {
    // as if both sides of a merge landed: one entry fixed on theirs, one stale from ours
    'module.ts': { exports: { unusedExport: {}, ghostFromTheirBranch: {} } },
    'package.json': { dependencies: { 'unused-pkg': {}, 'used-pkg': {} } },
    'unused.ts': { files: { 'unused.ts': {} } },
  });

  exec('knip --suppress-all', { cwd });

  const after: Suppressions = JSON.parse(await read(cwd));
  assert(after.suppressions['module.ts']?.exports?.['anotherUnused']);
  assert(after.suppressions['module.ts']?.exports?.['unusedExport']);
  assert(!after.suppressions['module.ts']?.exports?.['ghostFromTheirBranch']);
  assert.equal(exec('knip', { cwd }).status, 0);
});

test('--suppress-all preserves arbitrary metadata on entries it keeps', async () => {
  const cwd = await copyFixture('fixtures/suppressions');
  await write(cwd, {
    'module.ts': { exports: { unusedExport: { until: '2099-12-31' } } },
  });

  exec('knip --suppress-all', { cwd });

  const after: Suppressions = JSON.parse(await read(cwd));
  assert.equal(after.suppressions['module.ts']?.exports?.['unusedExport']?.until, '2099-12-31');
  assert(after.suppressions['module.ts']?.exports?.['anotherUnused']);
});

test('--suppress-all keeps exports named __proto__ and constructor', async () => {
  const cwd = await copyFixture('fixtures/re-exports/aliased-ns');
  assert.equal(exec('knip --suppress-all', { cwd }).status, 0);
  await appendFile(join(cwd, '2-second.ts'), 'export const __proto__ = 3;\nexport const constructor = 4;\n');

  assert.equal(exec('knip --suppress-all', { cwd }).status, 0);
  const entries = JSON.parse(await read(cwd)).suppressions['2-second.ts'].exports;
  assert.deepEqual(entries, { ['__proto__']: {}, constructor: {}, second: {} });
  assert.equal(exec('knip --check-suppressions', { cwd }).status, 0);
});

for (const [type, fixture, addition, first, second] of [
  ['catalog', 'catalog-pnpm', '\ncatalogs:\n  legacy:\n    lodash: ^3.10.1\n', 'default.lodash', 'legacy.lodash'],
  ['catalogReferences', 'catalog-references', "  missing@^2: 'catalog:next'\n", 'default.missing', 'next.missing'],
] as const) {
  test(`A suppression for ${type} only applies to its own catalog`, async () => {
    const cwd = await copyFixture(`fixtures/dependencies/${fixture}`);
    const args = ['--include', type];
    assert.equal(exec([...args, '--suppress-all'], { cwd }).status, 0);
    await appendFile(join(cwd, 'pnpm-workspace.yaml'), addition);

    assert.equal(exec([...args, '--check-suppressions'], { cwd }).status, 1);
    assert.equal(exec([...args, '--suppress-all'], { cwd }).status, 0);
    const after: Suppressions = JSON.parse(await read(cwd));
    assert.deepEqual(after.suppressions['pnpm-workspace.yaml'][type], { [first]: {}, [second]: {} });
    assert.equal(exec([...args, '--check-suppressions'], { cwd }).status, 0);
  });
}

test('Scope flags filter what --suppress-all writes', async () => {
  const cwd = await copyFixture('fixtures/suppressions');
  await writeFile(join(cwd, FILE), JSON.stringify({ version: 1, suppressions: {} }, null, 2));

  exec('knip --suppress-all --exports', { cwd });

  const after: Suppressions = JSON.parse(await read(cwd));
  assert(after.suppressions['module.ts']?.exports?.['unusedExport']);
  assert(!after.suppressions['package.json']);
  assert(!after.suppressions['unused.ts']);
});
