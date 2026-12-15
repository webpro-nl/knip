import assert from 'node:assert/strict';
import fs, {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { main } from '../../src/index.ts';
import { createSession } from '../../src/session/session.ts';
import type { FileNode } from '../../src/types/module-graph.ts';
import type { ParsedCLIArgs } from '../../src/util/cli-arguments.ts';
import { join, toPosix } from '../../src/util/path.ts';
import { ResolutionCache } from '../../src/util/resolution-cache.ts';
import { createOptions } from '../helpers/create-options.ts';
import { exec } from '../helpers/exec.ts';

const skipIfBun = typeof Bun !== 'undefined' ? test.skip : test;

const setup = (t: test.TestContext, prefix = 'knip-cache-res-') => {
  const cwd = toPosix(realpathSync(mkdtempSync(join(tmpdir(), prefix))));
  const cacheLocation = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-cache-'))));
  t.after(() => {
    rmSync(cwd, { recursive: true, force: true });
    rmSync(cacheLocation, { recursive: true, force: true });
  });
  const run = async (args: Partial<ParsedCLIArgs> = {}) =>
    main(await createOptions({ cwd, args: { cache: true, 'cache-location': cacheLocation, ...args } }));
  return { cwd, cacheLocation, run };
};

// Backdate directory mtimes before the cold run so subsequent writes always advance mtime even on coarse timers
const backdateDir = (dir: string) => utimesSync(dir, 1, 1);

const parsePerfCount = (stdout: string, fnName: string): number => {
  const match = stdout.match(new RegExp(`^${fnName}\\s+(\\d+)\\s`, 'm'));
  return match ? Number(match[1]) : 0;
};

test('Cached file is re-analyzed when a file shadows and un-shadows a directory index', async t => {
  const { cwd, run } = setup(t);
  mkdirSync(join(cwd, 'src/util'), { recursive: true });
  writeFileSync(join(cwd, 'package.json'), '{"name":"cache-shadow","private":true,"main":"src/index.js"}\n');
  writeFileSync(join(cwd, 'src/util/index.js'), 'export const value = 11;\n');
  writeFileSync(join(cwd, 'src/index.js'), "import { value } from './util';\nconsole.log(value);\n");
  backdateDir(join(cwd, 'src'));
  backdateDir(join(cwd, 'src/util'));

  const cold = await run();
  assert.equal(cold.counters.files, 0);

  // Add shadower src/util.js -> src/util/index.js becomes unused
  writeFileSync(join(cwd, 'src/util.js'), 'export const value = 99999;\n');
  const shadowed = await run();
  assert.equal(shadowed.counters.files, 1);
  assert.deepEqual(Object.keys(shadowed.issues.files), ['src/util/index.js']);

  // Remove shadower src/util.js -> src/util/index.js becomes live again
  backdateDir(join(cwd, 'src'));
  unlinkSync(join(cwd, 'src/util.js'));
  const unshadowed = await run();
  assert.equal(unshadowed.counters.files, 0);
  assert.equal(unshadowed.counters.unresolved, 0);

  // Subsequent warm run stays clean
  const stable = await run();
  assert.equal(stable.counters.files, 0);
  assert.equal(stable.counters.unresolved, 0);
});

test('Cached file is re-analyzed when a higher-precedence extension shadows an import', async t => {
  const { cwd, run } = setup(t);
  mkdirSync(join(cwd, 'src'), { recursive: true });
  writeFileSync(join(cwd, 'package.json'), '{"name":"cache-ext-shadow","private":true,"main":"src/index.ts"}\n');
  writeFileSync(join(cwd, 'src/util.ts'), 'export const value = 1;\n');
  writeFileSync(join(cwd, 'src/index.ts'), "import { value } from './util';\nconsole.log(value);\n");
  backdateDir(join(cwd, 'src'));

  assert.equal((await run()).counters.files, 0);

  writeFileSync(join(cwd, 'src/util.js'), 'export const value = 2;\n');
  const shadowed = await run();
  assert.equal(shadowed.counters.files, 1);
  assert.deepEqual(Object.keys(shadowed.issues.files), ['src/util.ts']);

  backdateDir(join(cwd, 'src'));
  unlinkSync(join(cwd, 'src/util.js'));
  assert.equal((await run()).counters.files, 0);
});

test(
  'Cached file is re-analyzed when a symlink is retargeted or replaced by a file',
  { skip: process.platform === 'win32' },
  async t => {
    const { cwd, run } = setup(t);
    mkdirSync(join(cwd, 'src'), { recursive: true });
    writeFileSync(join(cwd, 'package.json'), '{"name":"cache-symlink","private":true,"main":"src/index.js"}\n');
    writeFileSync(join(cwd, 'src/a.js'), 'export const keep = 1;\n');
    writeFileSync(join(cwd, 'src/b.js'), 'export const keep = 1;\nexport const UNUSED_EXPORT = 999;\n');
    symlinkSync('./a.js', join(cwd, 'src/link.js'));
    writeFileSync(join(cwd, 'src/index.js'), "import { keep } from './link.js';\nconsole.log(keep);\n");
    backdateDir(join(cwd, 'src'));

    const cold = await run();
    assert.equal(cold.counters.files, 1);
    assert.deepEqual(Object.keys(cold.issues.files), ['src/b.js']);
    assert.equal(cold.counters.exports, 0);

    // Retarget symlink from ./a.js -> ./b.js (and pin dir mtime to prove realpath tracking catches same-tick retargets too)
    const srcMtime = statSync(join(cwd, 'src')).mtime;
    unlinkSync(join(cwd, 'src/link.js'));
    symlinkSync('./b.js', join(cwd, 'src/link.js'));
    utimesSync(join(cwd, 'src'), srcMtime, srcMtime);

    const retargeted = await run();
    assert.equal(retargeted.counters.files, 1);
    assert.deepEqual(Object.keys(retargeted.issues.files), ['src/a.js']);
    assert.equal(retargeted.counters.exports, 1);
    assert.deepEqual(Object.keys(retargeted.issues.exports['src/b.js']), ['UNUSED_EXPORT']);

    // Replace symlink with a regular file -> both a.js and b.js become unused
    unlinkSync(join(cwd, 'src/link.js'));
    writeFileSync(join(cwd, 'src/link.js'), 'export const keep = 2;\n');
    const replaced = await run();
    assert.equal(replaced.counters.files, 2);
    assert.deepEqual(Object.keys(replaced.issues.files).sort(), ['src/a.js', 'src/b.js']);
    assert.equal(replaced.counters.exports, 0);
  }
);

test(
  'Cached file is re-analyzed for extensionless, directory, and chained symlink retargets',
  { skip: process.platform === 'win32' },
  async t => {
    const { cwd, run } = setup(t);
    mkdirSync(join(cwd, 'src/v1'), { recursive: true });
    mkdirSync(join(cwd, 'src/v2'), { recursive: true });
    mkdirSync(join(cwd, 'links'), { recursive: true });
    writeFileSync(
      join(cwd, 'package.json'),
      '{"name":"cache-symlink-variants","private":true,"main":"src/index.js"}\n'
    );
    writeFileSync(join(cwd, 'src/a.js'), 'export const a = 1;\n');
    writeFileSync(join(cwd, 'src/b.js'), 'export const a = 2;\n');
    writeFileSync(join(cwd, 'src/v1/mod.js'), 'export const m = 1;\n');
    writeFileSync(join(cwd, 'src/v2/mod.js'), 'export const m = 2;\n');
    writeFileSync(join(cwd, 'src/c1.js'), 'export const c = 1;\n');
    writeFileSync(join(cwd, 'src/c2.js'), 'export const c = 2;\n');

    symlinkSync('./a.js', join(cwd, 'src/extless.js'));
    symlinkSync('./v1', join(cwd, 'src/current'));
    symlinkSync('../src/c1.js', join(cwd, 'links/hop.js'));
    symlinkSync('../links/hop.js', join(cwd, 'src/chain.js'));

    writeFileSync(
      join(cwd, 'src/index.js'),
      "import { a } from './extless';\nimport { m } from './current/mod.js';\nimport { c } from './chain.js';\nconsole.log(a, m, c);\n"
    );
    backdateDir(join(cwd, 'src'));
    backdateDir(join(cwd, 'links'));

    const cold = await run();
    assert.deepEqual(Object.keys(cold.issues.files).sort(), ['src/b.js', 'src/c2.js', 'src/v2/mod.js']);

    // Retarget extensionless symlink
    unlinkSync(join(cwd, 'src/extless.js'));
    symlinkSync('./b.js', join(cwd, 'src/extless.js'));
    const step1 = await run();
    assert.deepEqual(Object.keys(step1.issues.files).sort(), ['src/a.js', 'src/c2.js', 'src/v2/mod.js']);

    // Retarget directory symlink (with identical mtimes on v1 and v2)
    utimesSync(join(cwd, 'src/v1'), 1, 1);
    utimesSync(join(cwd, 'src/v2'), 1, 1);
    unlinkSync(join(cwd, 'src/current'));
    symlinkSync('./v2', join(cwd, 'src/current'));
    const step2 = await run();
    assert.deepEqual(Object.keys(step2.issues.files).sort(), ['src/a.js', 'src/c2.js', 'src/v1/mod.js']);

    // Retarget second hop in a chained symlink (note: src/ directory is untouched!)
    unlinkSync(join(cwd, 'links/hop.js'));
    symlinkSync('../src/c2.js', join(cwd, 'links/hop.js'));
    const step3 = await run();
    assert.deepEqual(Object.keys(step3.issues.files).sort(), ['src/a.js', 'src/c1.js', 'src/v1/mod.js']);
  }
);

test('Cached file is re-analyzed when shadowing occurs behind single- and multi-target tsconfig paths', async t => {
  const { cwd, run } = setup(t);
  mkdirSync(join(cwd, 'override'), { recursive: true });
  mkdirSync(join(cwd, 'base/util'), { recursive: true });
  writeFileSync(join(cwd, 'package.json'), '{"name":"cache-paths-shadow","private":true}\n');
  writeFileSync(
    join(cwd, 'tsconfig.json'),
    '{"compilerOptions":{"baseUrl":".","paths":{"@/*":["override/*","base/*"]}}}\n'
  );
  writeFileSync(join(cwd, 'index.ts'), "import { value } from '@/util';\nconsole.log(value);\n");
  writeFileSync(join(cwd, 'base/util/index.ts'), 'export const value = 1;\n');
  backdateDir(join(cwd, 'override'));
  backdateDir(join(cwd, 'base'));
  backdateDir(join(cwd, 'base/util'));

  assert.equal((await run()).counters.files, 0);

  // Add base/util.ts shadowing base/util/index.ts
  writeFileSync(join(cwd, 'base/util.ts'), 'export const value = 2;\n');
  const shadow1 = await run();
  assert.deepEqual(Object.keys(shadow1.issues.files), ['base/util/index.ts']);

  // Add override/util.ts shadowing base/util.ts in the earlier paths fallback target
  writeFileSync(join(cwd, 'override/util.ts'), 'export const value = 3;\n');
  const shadow2 = await run();
  assert.deepEqual(Object.keys(shadow2.issues.files).sort(), ['base/util.ts', 'base/util/index.ts']);

  // Remove override/util.ts -> falls back to base/util.ts
  backdateDir(join(cwd, 'override'));
  unlinkSync(join(cwd, 'override/util.ts'));
  const reverted = await run();
  assert.deepEqual(Object.keys(reverted.issues.files), ['base/util/index.ts']);
});

test('Cached file is re-analyzed when an unresolved target is created or an imported target is deleted', async t => {
  const { cwd, run } = setup(t);
  mkdirSync(join(cwd, 'src'), { recursive: true });
  writeFileSync(join(cwd, 'package.json'), '{"name":"cache-unresolved","private":true,"main":"src/index.ts"}\n');
  writeFileSync(join(cwd, 'src/index.ts'), "import { banana } from './sub/banana';\nconsole.log(banana);\n");
  backdateDir(join(cwd, 'src'));

  assert.equal((await run()).counters.unresolved, 1);

  mkdirSync(join(cwd, 'src/sub'), { recursive: true });
  writeFileSync(join(cwd, 'src/sub/banana.ts'), 'export const banana = 1;\n');
  const added = await run();
  assert.equal(added.counters.unresolved, 0);
  assert.equal(added.counters.files, 0);

  backdateDir(join(cwd, 'src/sub'));
  unlinkSync(join(cwd, 'src/sub/banana.ts'));
  assert.equal((await run()).counters.unresolved, 1);
});

test('Interleaved --production cache runs do not mask shadowing for default cached runs', async t => {
  const { cwd, run } = setup(t);
  mkdirSync(join(cwd, 'src/util'), { recursive: true });
  writeFileSync(join(cwd, 'package.json'), '{"name":"cache-cross-mode","private":true,"main":"src/index.js"}\n');
  writeFileSync(join(cwd, 'src/util/index.js'), 'export const value = 1;\n');
  writeFileSync(join(cwd, 'src/index.js'), "import { value } from './util';\nconsole.log(value);\n");
  backdateDir(join(cwd, 'src'));

  assert.equal((await run()).counters.files, 0);

  writeFileSync(join(cwd, 'src/util.js'), 'export const value = 2;\n');

  // Production run updates shared glob cache first
  const prod = await run({ production: true });
  assert.deepEqual(Object.keys(prod.issues.files), ['src/util/index.js']);

  // Default run must still detect that its own cached resolutions predate src/util.js
  const def = await run();
  assert.deepEqual(Object.keys(def.issues.files), ['src/util/index.js']);
});

test('Warm unchanged run makes zero extra resolver calls and shadowing invalidates only affected importers', t => {
  const cwd = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-cache-perf-'))));
  const cacheLocation = toPosix(realpathSync(mkdtempSync(join(tmpdir(), 'knip-cache-'))));
  t.after(() => {
    rmSync(cwd, { recursive: true, force: true });
    rmSync(cacheLocation, { recursive: true, force: true });
  });

  mkdirSync(join(cwd, 'src/util'), { recursive: true });
  mkdirSync(join(cwd, 'src/feature'), { recursive: true });
  writeFileSync(join(cwd, 'package.json'), '{"name":"cache-perf","private":true,"main":"src/index.js"}\n');
  writeFileSync(join(cwd, 'src/util/index.js'), 'export const value = 1;\n');
  writeFileSync(join(cwd, 'src/feature/leaf.js'), 'export const leaf = 1;\n');
  writeFileSync(join(cwd, 'src/feature/mid.js'), "import { leaf } from './leaf';\nexport const mid = leaf + 1;\n");
  writeFileSync(join(cwd, 'src/feature/top.js'), "import { mid } from './mid';\nexport const top = mid + 1;\n");
  writeFileSync(
    join(cwd, 'src/index.js'),
    "import { value } from './util';\nimport { top } from './feature/top';\nconsole.log(value, top);\n"
  );
  backdateDir(join(cwd, 'src'));
  backdateDir(join(cwd, 'src/util'));
  backdateDir(join(cwd, 'src/feature'));

  const baseArgs = [
    '--no-progress',
    '--cache',
    '--cache-location',
    cacheLocation,
    '--performance-fn',
    'resolveModuleSync',
    '--performance-fn',
    'getImportsAndExports',
  ];

  // 1. Cold run populates cache
  const cold = exec(baseArgs, { cwd });
  assert.equal(cold.status, 0);
  assert.equal(parsePerfCount(cold.stdout, 'getImportsAndExports'), 5);
  assert.ok(parsePerfCount(cold.stdout, 'resolveModuleSync') > 0);

  // Pin all cache file mtimes to verify warm unchanged runs write nothing
  const cacheFiles = readdirSync(cacheLocation).map(name => {
    const filePath = join(cacheLocation, name);
    utimesSync(filePath, 1, 1);
    return { filePath, bytes: readFileSync(filePath) };
  });

  // 2. Warm unchanged run: ZERO resolver calls, ZERO re-analyses, ZERO cache writes
  const warm = exec(baseArgs, { cwd });
  assert.equal(warm.status, 0);
  assert.equal(parsePerfCount(warm.stdout, 'resolveModuleSync'), 0);
  assert.equal(parsePerfCount(warm.stdout, 'getImportsAndExports'), 0);
  for (const { filePath, bytes } of cacheFiles) {
    assert.deepEqual(readFileSync(filePath), bytes);
    assert.equal(statSync(filePath).mtimeMs, 1000);
  }

  // 3. Add src/util.js shadowing src/util/index.js: only src/index.js + src/util.js are analyzed; src/feature/* stays warm
  writeFileSync(join(cwd, 'src/util.js'), 'export const value = 2;\n');
  const shadowed = exec(baseArgs, { cwd });
  assert.equal(shadowed.status, 1);
  assert.match(shadowed.stdout, /src\/util\/index\.js/);
  assert.doesNotMatch(shadowed.stdout, /src\/util\.js/);
  assert.equal(parsePerfCount(shadowed.stdout, 'getImportsAndExports'), 2);

  // 4. Subsequent warm unchanged run is back to ZERO resolver calls and ZERO re-analyses
  const warmAfter = exec(baseArgs, { cwd });
  assert.equal(warmAfter.status, 1);
  assert.match(warmAfter.stdout, /src\/util\/index\.js/);
  assert.equal(parsePerfCount(warmAfter.stdout, 'resolveModuleSync'), 0);
  assert.equal(parsePerfCount(warmAfter.stdout, 'getImportsAndExports'), 0);
});

test('Session with --cache invalidates cached importers when targets are added and deleted', async t => {
  const { cwd, cacheLocation } = setup(t, 'knip-session-shadow-');
  const args = { cache: true, 'cache-location': cacheLocation };
  mkdirSync(join(cwd, 'src'), { recursive: true });
  writeFileSync(join(cwd, 'package.json'), '{"name":"session-shadow","private":true,"main":"src/index.ts"}\n');
  writeFileSync(join(cwd, 'src/index.ts'), "import { banana } from './banana';\nconsole.log(banana);\n");
  backdateDir(join(cwd, 'src'));

  assert.equal((await main(await createOptions({ cwd, args }))).counters.unresolved, 1);

  const session = await createSession(await createOptions({ cwd, args, isSession: true }));
  assert.deepEqual(Object.keys(session.getIssues().issues.unresolved['src/index.ts']), ['./banana']);

  const filePath = join(cwd, 'src/banana.ts');
  writeFileSync(filePath, 'export const banana = 1;\n');
  await session.handleFileChanges([{ type: 'added', filePath }]);
  const added = session.getIssues();
  assert.equal(added.counters.unresolved, 0);
  assert.equal(added.counters.files, 0);
  assert.equal(added.counters.exports, 0);

  unlinkSync(filePath);
  await session.handleFileChanges([{ type: 'deleted', filePath }]);
  assert.deepEqual(Object.keys(session.getIssues().issues.unresolved['src/index.ts']), ['./banana']);
});

test('Missing or corrupt resolution snapshot falls back safely and detects shadowing', async t => {
  const { cwd, cacheLocation, run } = setup(t);
  mkdirSync(join(cwd, 'src/util'), { recursive: true });
  writeFileSync(join(cwd, 'package.json'), '{"name":"cache-recover","private":true,"main":"src/index.js"}\n');
  writeFileSync(join(cwd, 'src/util/index.js'), 'export const value = 1;\n');
  writeFileSync(join(cwd, 'src/index.js'), "import { value } from './util';\nconsole.log(value);\n");
  backdateDir(join(cwd, 'src'));

  assert.equal((await run()).counters.files, 0);

  const resCache = readdirSync(cacheLocation).find(name => name.startsWith('resolutions-'));
  assert.ok(resCache);
  writeFileSync(join(cacheLocation, resCache), Buffer.from([0xff]));
  writeFileSync(join(cwd, 'src/util.js'), 'export const value = 2;\n');

  const recovered = await run();
  assert.equal(recovered.counters.files, 1);
  assert.deepEqual(Object.keys(recovered.issues.files), ['src/util/index.js']);
});

test(
  'Cached file is re-analyzed for dotted-target, TS extension-alias, and nested-index chained symlinks',
  { skip: process.platform === 'win32' },
  async t => {
    const { cwd, run } = setup(t);
    mkdirSync(join(cwd, 'src/util'), { recursive: true });
    mkdirSync(join(cwd, 'src/v1'), { recursive: true });
    mkdirSync(join(cwd, 'links'), { recursive: true });
    writeFileSync(join(cwd, 'package.json'), '{"name":"cache-symlink-edges","private":true,"main":"src/index.ts"}\n');

    // 1. Same-prefix dotted target: ./config -> src/config.js -> links/cfg-hop.js -> src/config.dev.js
    writeFileSync(join(cwd, 'src/config.dev.js'), 'export const cfg = 1;\n');
    writeFileSync(join(cwd, 'src/config.prod.js'), 'export const cfg = 2;\n');
    symlinkSync('../src/config.dev.js', join(cwd, 'links/cfg-hop.js'));
    symlinkSync('../links/cfg-hop.js', join(cwd, 'src/config.js'));

    // 2. Same-prefix dotted index target: ./util -> src/util/index.js -> links/idx-hop.js -> src/util/index.dev.js
    writeFileSync(join(cwd, 'src/util/index.dev.js'), 'export const util = 1;\n');
    writeFileSync(join(cwd, 'src/util/index.prod.js'), 'export const util = 2;\n');
    symlinkSync('../src/util/index.dev.js', join(cwd, 'links/idx-hop.js'));
    symlinkSync('../../links/idx-hop.js', join(cwd, 'src/util/index.js'));

    // 3. TS ESM extensionAlias symlink: ./aliased.js -> src/aliased.ts -> links/ts-hop.ts -> src/a.ts
    writeFileSync(join(cwd, 'src/a.ts'), 'export const a = 1;\n');
    writeFileSync(join(cwd, 'src/b.ts'), 'export const a = 2;\n');
    symlinkSync('../src/a.ts', join(cwd, 'links/ts-hop.ts'));
    symlinkSync('../links/ts-hop.ts', join(cwd, 'src/aliased.ts'));

    // 4. Directory symlink containing symlinked index: ./dir -> src/v1, src/v1/index.js -> links/dir-hop.js -> src/d1.js
    writeFileSync(join(cwd, 'src/d1.js'), 'export const d = 1;\n');
    writeFileSync(join(cwd, 'src/d2.js'), 'export const d = 2;\n');
    symlinkSync('../src/d1.js', join(cwd, 'links/dir-hop.js'));
    symlinkSync('../../links/dir-hop.js', join(cwd, 'src/v1/index.js'));
    symlinkSync('./v1', join(cwd, 'src/dir'));

    writeFileSync(
      join(cwd, 'src/index.ts'),
      [
        "import { cfg } from './config';",
        "import { util } from './util';",
        "import { a } from './aliased.js';",
        "import { d } from './dir';",
        'console.log(cfg, util, a, d);',
      ].join('\n') + '\n'
    );
    backdateDir(join(cwd, 'src'));
    backdateDir(join(cwd, 'src/util'));
    backdateDir(join(cwd, 'src/v1'));
    backdateDir(join(cwd, 'links'));

    const cold = await run();
    assert.deepEqual(Object.keys(cold.issues.files).sort(), [
      'src/b.ts',
      'src/config.prod.js',
      'src/d2.js',
      'src/util/index.prod.js',
    ]);

    // Retarget 1: dotted file target (src/ dir mtime untouched!)
    unlinkSync(join(cwd, 'links/cfg-hop.js'));
    symlinkSync('../src/config.prod.js', join(cwd, 'links/cfg-hop.js'));
    const step1 = await run();
    assert.deepEqual(Object.keys(step1.issues.files).sort(), [
      'src/b.ts',
      'src/config.dev.js',
      'src/d2.js',
      'src/util/index.prod.js',
    ]);

    // Retarget 2: dotted index target (src/ and src/util/ mtimes untouched!)
    unlinkSync(join(cwd, 'links/idx-hop.js'));
    symlinkSync('../src/util/index.prod.js', join(cwd, 'links/idx-hop.js'));
    const step2 = await run();
    assert.deepEqual(Object.keys(step2.issues.files).sort(), [
      'src/b.ts',
      'src/config.dev.js',
      'src/d2.js',
      'src/util/index.dev.js',
    ]);

    // Retarget 3: TS ESM .js -> .ts extensionAlias symlink (src/ mtime untouched!)
    unlinkSync(join(cwd, 'links/ts-hop.ts'));
    symlinkSync('../src/b.ts', join(cwd, 'links/ts-hop.ts'));
    const step3 = await run();
    assert.deepEqual(Object.keys(step3.issues.files).sort(), [
      'src/a.ts',
      'src/config.dev.js',
      'src/d2.js',
      'src/util/index.dev.js',
    ]);

    // Retarget 4: symlinked index inside symlinked directory (src/ and src/v1/ mtimes untouched!)
    unlinkSync(join(cwd, 'links/dir-hop.js'));
    symlinkSync('../src/d2.js', join(cwd, 'links/dir-hop.js'));
    const step4 = await run();
    assert.deepEqual(Object.keys(step4.issues.files).sort(), [
      'src/a.ts',
      'src/config.dev.js',
      'src/d1.js',
      'src/util/index.dev.js',
    ]);
  }
);

skipIfBun('Cold-cache TS ESM extension-alias imports make zero lstatSync calls', async t => {
  const { cwd, run } = setup(t, 'knip-ts-esm-lstat-');
  mkdirSync(join(cwd, 'src'), { recursive: true });
  writeFileSync(join(cwd, 'package.json'), '{"name":"ts-esm-lstat","private":true,"main":"src/index.ts"}\n');
  writeFileSync(join(cwd, 'src/a.ts'), 'export const a = 1;\n');
  writeFileSync(join(cwd, 'src/b.tsx'), 'export const b = 2;\n');
  writeFileSync(join(cwd, 'src/c.d.ts'), 'export type C = number;\n');
  writeFileSync(join(cwd, 'src/d.mts'), 'export const d = 4;\n');
  writeFileSync(join(cwd, 'src/e.cts'), 'export const e = 5;\n');
  writeFileSync(join(cwd, 'src/f.tsx'), 'export const f = 6;\n');
  writeFileSync(
    join(cwd, 'src/index.ts'),
    [
      "import { a } from './a.js';",
      "import { b } from './b.js';",
      "import type { C } from './c.js';",
      "import { d } from './d.mjs';",
      "import { e } from './e.cjs';",
      "import { f } from './f.jsx';",
      'const c: C = a + b + d + e + f;',
      'console.log(c);',
    ].join('\n') + '\n'
  );

  const lstats = t.mock.method(fs, 'lstatSync');
  syncBuiltinESMExports();
  try {
    const cold = await run();
    assert.equal(cold.counters.files, 0);
    assert.equal(cold.counters.unresolved, 0);
    const projectLstats = lstats.mock.calls.filter(
      call => typeof call.arguments[0] === 'string' && toPosix(call.arguments[0]).startsWith(`${cwd}/src/`)
    );
    assert.equal(projectLstats.length, 0);
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
});

skipIfBun(
  'Extension-alias symlink probing stops at regular files without probing impossible double extensions',
  { skip: process.platform === 'win32' },
  async t => {
    const { cwd, run } = setup(t, 'knip-ts-esm-dir-symlink-');
    mkdirSync(join(cwd, 'src/v1'), { recursive: true });
    mkdirSync(join(cwd, 'src/v2'), { recursive: true });
    writeFileSync(join(cwd, 'package.json'), '{"name":"ts-esm-dir-link","private":true,"main":"src/index.ts"}\n');
    writeFileSync(join(cwd, 'src/v1/mod.ts'), 'export const m = 1;\n');
    writeFileSync(join(cwd, 'src/v2/mod.ts'), 'export const m = 2;\n');
    symlinkSync('./v1', join(cwd, 'src/current'));
    writeFileSync(join(cwd, 'src/index.ts'), "import { m } from './current/mod.js';\nconsole.log(m);\n");
    backdateDir(join(cwd, 'src'));

    const lstats = t.mock.method(fs, 'lstatSync');
    syncBuiltinESMExports();
    try {
      const cold = await run();
      assert.deepEqual(Object.keys(cold.issues.files), ['src/v2/mod.ts']);
      const probed = lstats.mock.calls
        .map(call => (typeof call.arguments[0] === 'string' ? toPosix(call.arguments[0]) : ''))
        .filter(p => p.startsWith(`${cwd}/src/current/mod`));
      assert.equal(
        probed.some(p => p.includes('/mod.js.')),
        false,
        `Should not probe mod.js.<ext>, got: ${probed.join(', ')}`
      );
      assert.equal(
        probed.some(p => p.endsWith('/mod.tsx') || p.endsWith('/mod.d.ts')),
        false,
        `Should stop once regular file mod.ts is found, got: ${probed.join(', ')}`
      );
    } finally {
      t.mock.restoreAll();
      syncBuiltinESMExports();
    }

    // Verify directory symlink retargeting still works
    utimesSync(join(cwd, 'src/v1'), 1, 1);
    utimesSync(join(cwd, 'src/v2'), 1, 1);
    unlinkSync(join(cwd, 'src/current'));
    symlinkSync('./v2', join(cwd, 'src/current'));
    const retargeted = await run();
    assert.deepEqual(Object.keys(retargeted.issues.files), ['src/v1/mod.ts']);
  }
);

test(
  'Rebuilding a missing resolutions cache from an existing root-graph cache preserves symlink tracking',
  { skip: process.platform === 'win32' },
  async t => {
    const { cwd, cacheLocation, run } = setup(t, 'knip-rebuild-symlinks-');
    mkdirSync(join(cwd, 'src'), { recursive: true });
    mkdirSync(join(cwd, 'links'), { recursive: true });
    writeFileSync(join(cwd, 'package.json'), '{"name":"cache-rebuild-links","private":true,"main":"src/index.js"}\n');
    writeFileSync(join(cwd, 'src/c1.js'), 'export const c = 1;\n');
    writeFileSync(join(cwd, 'src/c2.js'), 'export const c = 2;\n');
    symlinkSync('../src/c1.js', join(cwd, 'links/hop.js'));
    symlinkSync('../links/hop.js', join(cwd, 'src/chain.js'));
    writeFileSync(join(cwd, 'src/index.js'), "import { c } from './chain.js';\nconsole.log(c);\n");
    backdateDir(join(cwd, 'src'));
    backdateDir(join(cwd, 'links'));

    const cold = await run();
    assert.deepEqual(Object.keys(cold.issues.files), ['src/c2.js']);

    // Delete only resolutions-*.cache, leaving root-graph-*.cache intact (simulates upgrade / partial delete)
    const resCache = readdirSync(cacheLocation).find(name => name.startsWith('resolutions-'));
    assert.ok(resCache);
    unlinkSync(join(cacheLocation, resCache));

    // Warm run validates cached root-graph entries and rebuilds resolutions-*.cache without re-analyzing src/index.js
    const rebuilt = await run();
    assert.deepEqual(Object.keys(rebuilt.issues.files), ['src/c2.js']);

    // Retarget second hop in the chained symlink (src/ directory mtime is untouched!)
    unlinkSync(join(cwd, 'links/hop.js'));
    symlinkSync('../src/c2.js', join(cwd, 'links/hop.js'));
    const retargeted = await run();
    assert.deepEqual(Object.keys(retargeted.issues.files), ['src/c1.js']);
  }
);

test('Session clears resolution change state after add/delete and invalidates unvisited affected cached files', async t => {
  const { cwd, cacheLocation } = setup(t, 'knip-session-clear-');
  const args = { cache: true, 'cache-location': cacheLocation };
  mkdirSync(join(cwd, 'src/leaf'), { recursive: true });
  writeFileSync(join(cwd, 'package.json'), '{"name":"session-clear","private":true,"main":"src/index.ts"}\n');
  writeFileSync(join(cwd, 'src/other.ts'), 'export const other = 1;\n');
  writeFileSync(join(cwd, 'src/leaf/index.ts'), 'export const leaf = 1;\n');
  writeFileSync(join(cwd, 'src/helper.ts'), "import { leaf } from './leaf';\nexport const helper = leaf + 1;\n");
  writeFileSync(
    join(cwd, 'src/index.ts'),
    "import { other } from './other';\nimport { helper } from './helper';\nimport { banana } from './banana';\nconsole.log(other, helper, banana);\n"
  );
  backdateDir(join(cwd, 'src'));
  backdateDir(join(cwd, 'src/leaf'));

  assert.equal((await main(await createOptions({ cwd, args }))).counters.unresolved, 1);

  const session = await createSession(await createOptions({ cwd, args, isSession: true }));

  // 1. Add src/banana.ts -> marks src/ changed and resolves ./banana
  const bananaPath = join(cwd, 'src/banana.ts');
  writeFileSync(bananaPath, 'export const banana = 1;\n');
  await session.handleFileChanges([{ type: 'added', filePath: bananaPath }]);
  assert.equal(session.getIssues().counters.unresolved, 0);

  // 2. Non-incremental modified event drops ./helper from graph (still warm in cache)
  const indexPath = join(cwd, 'src/index.ts');
  writeFileSync(
    indexPath,
    "import { other } from './other';\nimport { banana } from './banana';\nconsole.log(other, banana);\n"
  );
  await session.handleFileChanges([{ type: 'modified', filePath: indexPath }]);
  assert.deepEqual(Object.keys(session.getIssues().issues.files).sort(), ['src/helper.ts', 'src/leaf/index.ts']);

  // 3. Subsequent non-incremental modified event re-adds ./helper with NO add/delete: must NOT re-validate cached files
  const validate = t.mock.method(ResolutionCache.prototype, 'isFileResolutionValid');
  writeFileSync(
    indexPath,
    "import { other } from './other';\nimport { banana } from './banana';\nimport { helper } from './helper';\nconsole.log(other, banana, helper);\n"
  );
  await session.handleFileChanges([{ type: 'modified', filePath: indexPath }]);
  assert.equal(validate.mock.callCount(), 0);
  assert.equal(session.getIssues().counters.files, 0);

  // 4. While ./helper is unreferenced, adding a shadower src/leaf.ts must still invalidate cached helper.ts when re-imported
  writeFileSync(
    indexPath,
    "import { other } from './other';\nimport { banana } from './banana';\nconsole.log(other, banana);\n"
  );
  await session.handleFileChanges([{ type: 'modified', filePath: indexPath }]);
  const leafShadow = join(cwd, 'src/leaf.ts');
  writeFileSync(leafShadow, 'export const leaf = 2;\n');
  await session.handleFileChanges([{ type: 'added', filePath: leafShadow }]);

  writeFileSync(
    indexPath,
    "import { other } from './other';\nimport { banana } from './banana';\nimport { helper } from './helper';\nconsole.log(other, banana, helper);\n"
  );
  await session.handleFileChanges([{ type: 'modified', filePath: indexPath }]);
  assert.deepEqual(Object.keys(session.getIssues().issues.files), ['src/leaf/index.ts']);
});

test(
  'ResolutionCache and session clear lstat cache when paths toggle between regular entries and symlinks',
  { skip: process.platform === 'win32' },
  async t => {
    const { cwd, cacheLocation } = setup(t, 'knip-lstat-toggle-');
    mkdirSync(join(cwd, 'src/current'), { recursive: true });
    mkdirSync(join(cwd, 'src/v1'), { recursive: true });
    mkdirSync(join(cwd, 'src/v2'), { recursive: true });
    mkdirSync(join(cwd, 'src/other'), { recursive: true });
    mkdirSync(join(cwd, 'links'), { recursive: true });

    const aPath = join(cwd, 'src/a.js');
    const bPath = join(cwd, 'src/b.js');
    const v1ModPath = join(cwd, 'src/v1/mod.js');
    const v2ModPath = join(cwd, 'src/v2/mod.js');
    const indexPath = join(cwd, 'src/index.js');
    writeFileSync(aPath, 'export const v = 1;\n');
    writeFileSync(bPath, 'export const v = 2;\n');
    writeFileSync(v1ModPath, 'export const m = 1;\n');
    writeFileSync(v2ModPath, 'export const m = 2;\n');
    symlinkSync('../a.js', join(cwd, 'src/current/mod.js'));
    symlinkSync('../src/v1', join(cwd, 'links/dir-hop'));

    const rc = new ResolutionCache({
      cacheLocation,
      isProduction: false,
      cwd,
      extensions: ['.js', '.ts'],
      resolvePathAliases: undefined,
    });
    const makeNode = (specifier: string, filePath: string): FileNode =>
      ({
        imports: {
          imports: new Set([{ specifier, filePath }]),
          unresolved: new Set(),
        },
      }) as unknown as FileNode;

    // 1. Record while src/current is a regular directory (populates lstat cache for src/current as non-symlink)
    rc.recordAnalyzedFile(indexPath, makeNode('./current/mod.js', aPath));

    // 2. Toggle src/current from regular directory -> symlink -> links/dir-hop -> src/v1
    rmSync(join(cwd, 'src/current'), { recursive: true, force: true });
    symlinkSync('../links/dir-hop', join(cwd, 'src/current'));
    rc.markPathsChanged([join(cwd, 'src/current/mod.js')], [join(cwd, 'src/current/mod.js')]);
    const v1Node = makeNode('./current/mod.js', v1ModPath);
    rc.recordAnalyzedFile(indexPath, v1Node);

    // 3. Retarget chained hop links/dir-hop -> src/v2 and notify an unrelated directory change
    unlinkSync(join(cwd, 'links/dir-hop'));
    symlinkSync('../src/v2', join(cwd, 'links/dir-hop'));
    rc.markPathsChanged([join(cwd, 'src/other/unrelated.js')], []);
    assert.equal(
      rc.isFileResolutionValid(indexPath, v1Node, () => v2ModPath),
      false,
      'Toggled directory symlink must be tracked after lstat cache reset'
    );

    // 4. End-to-end session toggle: regular file -> symlink -> retargeted symlink -> regular file
    const { cwd: sessionCwd, cacheLocation: sessionCache } = setup(t, 'knip-session-toggle-');
    const args = { cache: true, 'cache-location': sessionCache };
    mkdirSync(join(sessionCwd, 'src'), { recursive: true });
    writeFileSync(join(sessionCwd, 'package.json'), '{"name":"session-toggle","private":true,"main":"src/index.js"}\n');
    writeFileSync(join(sessionCwd, 'src/a.js'), 'export const keep = 1;\n');
    writeFileSync(join(sessionCwd, 'src/b.js'), 'export const keep = 1;\nexport const UNUSED_EXPORT = 999;\n');
    const linkPath = join(sessionCwd, 'src/link.js');
    writeFileSync(linkPath, 'export const keep = 0;\n');
    writeFileSync(join(sessionCwd, 'src/index.js'), "import { keep } from './link.js';\nconsole.log(keep);\n");
    backdateDir(join(sessionCwd, 'src'));

    const session = await createSession(await createOptions({ cwd: sessionCwd, args, isSession: true }));
    assert.deepEqual(Object.keys(session.getIssues().issues.files).sort(), ['src/a.js', 'src/b.js']);

    // Regular file -> symlink to ./a.js
    unlinkSync(linkPath);
    symlinkSync('./a.js', linkPath);
    await session.handleFileChanges([
      { type: 'deleted', filePath: linkPath },
      { type: 'added', filePath: linkPath },
    ]);
    assert.equal('src/a.js' in session.getIssues().issues.files, false);
    assert.equal('src/b.js' in session.getIssues().issues.files, true);

    // Retarget symlink ./a.js -> ./b.js
    unlinkSync(linkPath);
    symlinkSync('./b.js', linkPath);
    await session.handleFileChanges([
      { type: 'deleted', filePath: linkPath },
      { type: 'added', filePath: linkPath },
    ]);
    assert.equal('src/a.js' in session.getIssues().issues.files, true);
    assert.equal('src/b.js' in session.getIssues().issues.files, false);
    assert.deepEqual(Object.keys(session.getIssues().issues.exports['src/b.js']), ['UNUSED_EXPORT']);

    // Symlink -> regular file
    unlinkSync(linkPath);
    writeFileSync(linkPath, 'export const keep = 2;\n');
    await session.handleFileChanges([
      { type: 'deleted', filePath: linkPath },
      { type: 'added', filePath: linkPath },
    ]);
    assert.deepEqual(Object.keys(session.getIssues().issues.files).sort(), ['src/a.js', 'src/b.js']);
    assert.equal(session.getIssues().counters.exports, 0);
  }
);
