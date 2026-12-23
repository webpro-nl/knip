import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { main } from '../../src/index.ts';
import { type Input, toEntryPath, toEntry } from '../../src/util/input.ts';
import { join } from '../../src/util/path.ts';
import { WorkspaceWorker } from '../../src/WorkspaceWorker.ts';
import baseCounters from '../helpers/baseCounters.ts';
import { createOptions } from '../helpers/create-options.ts';
import { resolve } from '../helpers/resolve.ts';

const cwd = resolve('fixtures/plugin-config/plugin-entry-dir');
const app = join(cwd, 'packages/app');

// Plugin inputs are injected into one workspace's worker, so the spelling, base and group of a pattern are exact
const run = async (
  t: TestContext,
  inputs: Input[],
  { isProduction = false, isIncludeEntryExports = false, workspace = '.', dir = cwd } = {}
) => {
  const runPlugins = t.mock.method(WorkspaceWorker.prototype, 'runPlugins', async function (this: WorkspaceWorker) {
    return this.name === workspace ? inputs : [];
  });
  try {
    return await main(await createOptions({ cwd: dir, isProduction, isIncludeEntryExports }));
  } finally {
    runPlugins.mock.restore();
  }
};

for (const isProduction of [false, true]) {
  test(`Include exports from resolved plugin entries when opted in (isProduction: ${isProduction})`, async t => {
    const inputs = [
      toEntryPath('keep.ts', {
        production: true,
        dir: cwd,
        containingFilePath: join(app, 'package.json'),
        allowIncludeExports: true,
      }),
    ];
    const { issues, counters } = await run(t, inputs, { isProduction, isIncludeEntryExports: true });

    assert.deepEqual(Object.keys(issues.exports['keep.ts']), ['keep']);
    assert.deepEqual(counters, { ...baseCounters, exports: 1, files: 3, processed: 4, total: 4 });
  });

  test(`Skip exports from resolved plugin entries by default (isProduction: ${isProduction})`, async t => {
    const inputs = [
      toEntryPath('keep.ts', { production: true, dir: cwd, containingFilePath: join(app, 'package.json') }),
    ];
    const { counters } = await run(t, inputs, { isProduction, isIncludeEntryExports: true });

    assert.deepEqual(counters, { ...baseCounters, files: 3, processed: 4, total: 4 });
  });
}

const spellings = {
  'relative positive, relative negative': ['*.ts', '!skip.ts'],
  'relative positive, absolute negative': ['*.ts', `!${app}/skip.ts`],
  'absolute positive, relative negative': [`${app}/*.ts`, '!skip.ts'],
  'absolute positive, absolute negative': [`${app}/*.ts`, `!${app}/skip.ts`],
};

for (const [spelling, patterns] of Object.entries(spellings)) {
  test(`Resolve plugin entry patterns from dir (${spelling})`, async t => {
    const inputs = patterns.map(pattern => toEntry(pattern, { dir: app }));
    const { issues, counters } = await run(t, inputs);

    assert.deepEqual(Object.keys(issues.files).sort(), ['keep.ts', 'packages/app/skip.ts', 'skip.ts']);
    assert.deepEqual(counters, { ...baseCounters, files: 3, processed: 4, total: 4 });
  });

  test(`Resolve plugin production entry patterns from dir (${spelling})`, async t => {
    const inputs = patterns.map(pattern => toEntry(pattern, { production: true, dir: app }));
    const { issues, counters } = await run(t, inputs, { isProduction: true });

    assert.deepEqual(Object.keys(issues.files).sort(), ['keep.ts', 'packages/app/skip.ts', 'skip.ts']);
    assert.deepEqual(counters, { ...baseCounters, files: 3, processed: 4, total: 4 });
  });
}

test('Apply a negation with the same dir in a plugin group', async t => {
  const inputs = [
    { ...toEntry('*.ts'), dir: app, group: 'mocha' },
    { ...toEntry('!skip.ts'), dir: app, group: 'mocha' },
  ];
  const { issues, counters } = await run(t, inputs);

  assert.deepEqual(Object.keys(issues.files).sort(), ['keep.ts', 'packages/app/skip.ts', 'skip.ts']);
  assert.deepEqual(counters, { ...baseCounters, files: 3, processed: 4, total: 4 });
});

// A negation applies to the patterns that share its base, so these negations do not reach `packages/app/skip.ts`
// (same plugin group and same target as the positive pattern; a plugin names one base per script)
const otherBaseNegations = {
  'absolute negative without dir': toEntry(`!${app}/skip.ts`),
  'absolute negative with the workspace dir': { ...toEntry(`!${app}/skip.ts`), dir: cwd },
  'relative negative without dir': toEntry('!packages/app/skip.ts'),
};

for (const [spelling, negation] of Object.entries(otherBaseNegations)) {
  test(`Keep a negation with another base out of the group of a pattern with dir (${spelling})`, async t => {
    const inputs = [
      { ...toEntry(`${app}/*.ts`), dir: app, group: 'mocha' },
      { ...negation, group: 'mocha' },
    ];
    const { issues, counters } = await run(t, inputs);

    assert.deepEqual(Object.keys(issues.files).sort(), ['keep.ts', 'skip.ts']);
    assert.deepEqual(counters, { ...baseCounters, files: 2, processed: 4, total: 4 });
  });
}

test('Keep a pattern with dir out of the workspace negations added for a `**/` sibling', async t => {
  const inputs = [{ ...toEntry('keep.ts'), dir: app }, toEntry('**/test/*.ts')];
  const { issues, counters } = await run(t, inputs);

  assert.deepEqual(Object.keys(issues.files).sort(), ['keep.ts', 'packages/app/skip.ts', 'skip.ts']);
  assert.deepEqual(counters, { ...baseCounters, files: 3, processed: 4, total: 4 });
});

test('Keep a pattern with dir out of the workspace negations added for a `**/` sibling in a plugin group', async t => {
  const inputs = [
    { ...toEntry('keep.ts'), dir: app, group: 'mocha' },
    { ...toEntry('**/test/*.ts'), group: 'mocha' },
    { ...toEntry('!nothing.ts'), group: 'mocha' },
  ];
  const { issues, counters } = await run(t, inputs);

  assert.deepEqual(Object.keys(issues.files).sort(), ['keep.ts', 'packages/app/skip.ts', 'skip.ts']);
  assert.deepEqual(counters, { ...baseCounters, files: 3, processed: 4, total: 4 });
});

// A root pattern inside another workspace is also handed to that workspace, where it excludes the file in production
// mode
for (const [spelling, pattern] of Object.entries({ relative: 'packages/app/keep.ts', absolute: `${app}/keep.ts` })) {
  for (const isProduction of [false, true]) {
    test(`Hand a root entry pattern to the workspace that holds it (${spelling}, isProduction: ${isProduction})`, async t => {
      const inputs = [pattern, '**/test/*.ts'].map(id => toEntry(id, { production: isProduction }));
      const { issues, counters } = await run(t, inputs, { isProduction });

      assert.deepEqual(Object.keys(issues.files).sort(), ['keep.ts', 'packages/app/skip.ts', 'skip.ts']);
      assert.deepEqual(counters, { ...baseCounters, files: 3, processed: 4, total: 4 });
    });
  }
}

test('Scope a `**/` pattern of a plugin to its workspace', async t => {
  const containingFilePath = join(cwd, 'package.json');
  const { issues, counters } = await run(t, [toEntry('**/keep.ts', { containingFilePath }), toEntry('**/test/*.ts')]);

  assert.deepEqual(Object.keys(issues.files).sort(), ['packages/app/keep.ts', 'packages/app/skip.ts', 'skip.ts']);
  assert.deepEqual(counters, { ...baseCounters, files: 3, processed: 4, total: 4 });
});

test('Match a `**/` pattern from a config file across workspaces', async t => {
  const containingFilePath = join(cwd, 'tool.config.ts');
  const { issues, counters } = await run(t, [toEntry('**/keep.ts', { containingFilePath }), toEntry('**/test/*.ts')]);

  assert.deepEqual(Object.keys(issues.files).sort(), ['packages/app/skip.ts', 'skip.ts']);
  assert.deepEqual(counters, { ...baseCounters, files: 2, processed: 4, total: 4 });
});

// A pattern that names a directory above workspaces globs as written: only its `**/` siblings stay out of them
for (const pattern of ['./packages/**/keep.ts', 'packages/*/keep.ts']) {
  test(`Keep a root entry pattern across workspaces out of the negations added for a \`**/\` sibling (${pattern})`, async t => {
    const inputs = [toEntry(pattern), toEntry('**/test/*.ts')];
    const { issues, counters } = await run(t, inputs);

    assert.deepEqual(Object.keys(issues.files).sort(), ['keep.ts', 'packages/app/skip.ts', 'skip.ts']);
    assert.deepEqual(counters, { ...baseCounters, files: 3, processed: 4, total: 4 });
  });
}

test('Keep a root entry pattern of a plugin group with its negations', async t => {
  const inputs = ['packages/app/*.ts', '!packages/app/skip.ts'].map(id => ({ ...toEntry(id), group: 'mocha' }));
  const { issues, counters } = await run(t, inputs);

  assert.deepEqual(Object.keys(issues.files).sort(), ['keep.ts', 'packages/app/skip.ts', 'skip.ts']);
  assert.deepEqual(counters, { ...baseCounters, files: 3, processed: 4, total: 4 });
});

test('Exclude the files of a handed root development pattern in production mode', async t => {
  const { issues, counters } = await run(t, [toEntry('packages/app/keep.ts')], { isProduction: true });

  assert.deepEqual(Object.keys(issues.files).sort(), ['keep.ts', 'packages/app/skip.ts', 'skip.ts']);
  assert.deepEqual(counters, { ...baseCounters, files: 3, processed: 3, total: 4 });
});

test('Resolve plugin entry patterns from the dir of a sibling workspace', async t => {
  const inputs = [
    { ...toEntry('*.ts'), dir: app },
    { ...toEntry('!skip.ts'), dir: app },
  ];
  const { issues, counters } = await run(t, inputs, { workspace: 'packages/lib' });

  assert.deepEqual(Object.keys(issues.files).sort(), ['keep.ts', 'packages/app/skip.ts', 'skip.ts']);
  assert.deepEqual(counters, { ...baseCounters, files: 3, processed: 4, total: 4 });
});

const ignored = join(cwd, 'packages/ignored');
const ignoredSpellings = {
  'relative with dir': [{ ...toEntry('keep.ts'), dir: ignored }],
  'absolute with dir': [{ ...toEntry(`${ignored}/keep.ts`), dir: ignored }],
  'absolute with dir beside a `**/` sibling': [
    { ...toEntry(`${ignored}/keep.ts`), dir: ignored },
    toEntry('**/test/*.ts'),
  ],
};

for (const [spelling, inputs] of Object.entries(ignoredSpellings)) {
  test(`Keep a pattern with the dir of an ignored workspace out of it (${spelling})`, async t => {
    const { issues, counters } = await run(t, inputs);

    assert.deepEqual(Object.keys(issues.files).sort(), [
      'keep.ts',
      'packages/app/keep.ts',
      'packages/app/skip.ts',
      'skip.ts',
    ]);
    assert.deepEqual(counters, { ...baseCounters, files: 4, processed: 4, total: 4 });
  });
}

test('Exclude an absolute pattern inside an ignored workspace without dir', async t => {
  const input = toEntry(`${ignored}/keep.ts`);
  const { issues, counters } = await run(t, [input, { ...input, isListed: true }]);

  assert.deepEqual(Object.keys(issues.files).sort(), [
    'keep.ts',
    'packages/app/keep.ts',
    'packages/app/skip.ts',
    'skip.ts',
  ]);
  assert.deepEqual(counters, { ...baseCounters, files: 4, processed: 4, total: 4 });
});

// The ignored workspace of a non-root worker is negated relative to the worker's directory, as its other workspace
// negations are
const nestedIgnored = join(app, 'nested/ignored');
const nestedIgnoredSpellings = {
  'relative with dir': [{ ...toEntry('keep.ts'), dir: nestedIgnored }],
  'absolute with dir': [{ ...toEntry(`${nestedIgnored}/keep.ts`), dir: nestedIgnored }],
  'absolute with dir beside a `**/` sibling': [
    { ...toEntry(`${nestedIgnored}/keep.ts`), dir: nestedIgnored },
    toEntry('**/test/*.ts'),
  ],
};

for (const [spelling, inputs] of Object.entries(nestedIgnoredSpellings)) {
  test(`Keep a pattern with the dir of an ignored workspace nested in the worker's workspace out of it (${spelling})`, async t => {
    const { issues, counters } = await run(t, inputs, { workspace: 'packages/app' });

    assert.deepEqual(Object.keys(issues.files).sort(), [
      'keep.ts',
      'packages/app/keep.ts',
      'packages/app/skip.ts',
      'skip.ts',
    ]);
    assert.deepEqual(counters, { ...baseCounters, files: 4, processed: 4, total: 4 });
  });
}

const rootManifest = join(cwd, 'package.json');
const appManifest = join(app, 'package.json');
const ignoredEntryPaths = {
  'an ignored workspace': {
    inputs: [toEntryPath(`${ignored}/keep.ts`, { containingFilePath: rootManifest })],
    workspace: '.',
  },
  'a dot directory of an ignored workspace': {
    inputs: [toEntryPath(`${ignored}/.cfg/keep.ts`, { containingFilePath: rootManifest })],
    workspace: '.',
  },
  "an ignored workspace nested in the worker's workspace": {
    inputs: [toEntryPath(`${nestedIgnored}/keep.ts`, { containingFilePath: appManifest })],
    workspace: 'packages/app',
  },
};

for (const [location, { inputs, workspace }] of Object.entries(ignoredEntryPaths)) {
  test(`Keep a resolved plugin file in ${location} out of the entries`, async t => {
    const { issues, counters } = await run(t, inputs, { workspace });

    assert.deepEqual(Object.keys(issues.files).sort(), [
      'keep.ts',
      'packages/app/keep.ts',
      'packages/app/skip.ts',
      'skip.ts',
    ]);
    assert.deepEqual(counters, { ...baseCounters, files: 4, processed: 4, total: 4 });
  });
}

const patternsCwd = resolve('fixtures/plugin-config/plugin-entry-dir-ignore-patterns');

test('Keep a resolved plugin file beside an ignored workspace in the entries', async t => {
  const inputs = [
    toEntryPath(join(patternsCwd, 'apps/worker.ts'), { containingFilePath: join(patternsCwd, 'package.json') }),
  ];
  const { issues, counters } = await run(t, inputs, { dir: patternsCwd });

  assert.deepEqual(Object.keys(issues.files), ['packages/app/examples/keep/worker.ts']);
  assert.deepEqual(counters, { ...baseCounters, files: 1, processed: 2, total: 2 });
});

test('Keep a resolved plugin file in a workspace excepted from ignoreWorkspaces in the entries', async t => {
  const inputs = [
    toEntryPath(join(patternsCwd, 'packages/app/examples/keep/worker.ts'), {
      containingFilePath: join(patternsCwd, 'packages/app/package.json'),
    }),
  ];
  const { counters } = await run(t, inputs, { dir: patternsCwd, workspace: 'packages/app' });

  assert.deepEqual(counters, { ...baseCounters, dependencies: 1, processed: 1, total: 1 });
});
