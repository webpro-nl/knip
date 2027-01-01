import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from '../../src/util/path.ts';
import { showDiff } from '../helpers/diff.ts';
import { exec } from '../helpers/exec.ts';

const moduleCwd = resolve('fixtures/resolution/module-resolution-non-std');

test('knip --reporter github-actions (files, unlisted & unresolved)', () => {
  const actual = exec('knip --reporter github-actions', { cwd: moduleCwd }).stdout;
  const expected = `Unused files (1)
::error file=src/unused.ts,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Unused files::src/unused.ts
Unlisted dependencies (2)
::error file=src/index.ts,line=9,endLine=9,col=27,endColumn=27,title=✂️ Knip / Unlisted dependencies::unresolved in src/index.ts
::error file=src/index.ts,line=10,endLine=10,col=27,endColumn=27,title=✂️ Knip / Unlisted dependencies::@org/unresolved in src/index.ts
Unresolved imports (1)
::error file=src/index.ts,line=8,endLine=8,col=24,endColumn=24,title=✂️ Knip / Unresolved imports::./unresolved in src/index.ts`;
  if (actual !== expected) showDiff(actual, expected);
  assert.equal(actual, expected);
});

const rulesCwd = resolve('fixtures/tags-hints/rules');

test('knip --reporter github-actions (rules: unused export, unused dep, unresolved)', () => {
  const actual = exec('knip --reporter github-actions', { cwd: rulesCwd }).stdout;
  const expected = `Unused files (1)
::warning file=unused.ts,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Unused files::unused.ts
Unused dependencies (1)
::warning file=package.json,line=5,endLine=5,col=6,endColumn=6,title=✂️ Knip / Unused dependencies::unused in package.json
Unused devDependencies (1)
::warning file=package.json,line=9,endLine=9,col=6,endColumn=6,title=✂️ Knip / Unused devDependencies::@dev/unused in package.json
Referenced optional peerDependencies (1)
::warning file=package.json,line=12,endLine=12,col=6,endColumn=6,title=✂️ Knip / Referenced optional peerDependencies::optional-peer-dep in package.json
Unlisted dependencies (1)
::warning file=index.ts,line=5,endLine=5,col=8,endColumn=8,title=✂️ Knip / Unlisted dependencies::unlisted in index.ts
Unlisted binaries (1)
::warning file=package.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Unlisted binaries::unlisted in package.json
Unresolved imports (1)
::warning file=index.ts,line=4,endLine=4,col=8,endColumn=8,title=✂️ Knip / Unresolved imports::./unresolved in index.ts
Unused exports (2)
::warning file=exports.ts,line=2,endLine=2,col=14,endColumn=14,title=✂️ Knip / Unused exports::unused in exports.ts
::warning file=ns.ts,line=2,endLine=2,col=14,endColumn=14,title=✂️ Knip / Unused exports::unused in ns.ts
Unused exported types (2)
::warning file=exports.ts,line=5,endLine=5,col=13,endColumn=13,title=✂️ Knip / Unused exported types::UnusedType in exports.ts
::warning file=ns.ts,line=5,endLine=5,col=13,endColumn=13,title=✂️ Knip / Unused exported types::UnusedType in ns.ts
Unused exported enum members (1)
::warning file=exports.ts,line=15,endLine=15,col=3,endColumn=3,title=✂️ Knip / Unused exported enum members::unused in exports.ts
Duplicate exports (1)
::warning file=exports.ts,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Duplicate exports::used|default in exports.ts`;
  if (actual !== expected) showDiff(actual, expected);
  assert.equal(actual, expected);
});

const workspacesCwd = resolve('fixtures/workspaces/basic');

test('knip --reporter github-actions (workspaces: unused export, unused dep, unlisted dep)', () => {
  const actual = exec('knip --reporter github-actions', { cwd: workspacesCwd }).stdout;
  const expected = `Unused files (1)
::error file=docs/dangling.ts,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Unused files::docs/dangling.ts
Unused dependencies (4)
::error file=apps/backend/package.json,line=7,endLine=7,col=6,endColumn=6,title=✂️ Knip / Unused dependencies::picomatch in apps/backend/package.json
::error file=apps/backend/package.json,line=8,endLine=8,col=6,endColumn=6,title=✂️ Knip / Unused dependencies::next in apps/backend/package.json
::error file=package.json,line=11,endLine=11,col=6,endColumn=6,title=✂️ Knip / Unused dependencies::minimist in package.json
::error file=package.json,line=13,endLine=13,col=6,endColumn=6,title=✂️ Knip / Unused dependencies::zod in package.json
Unlisted dependencies (4)
::error file=apps/backend/index.ts,line=3,endLine=3,col=24,endColumn=24,title=✂️ Knip / Unlisted dependencies::globby in apps/backend/index.ts
::error file=apps/backend/index.ts,line=4,endLine=4,col=18,endColumn=18,title=✂️ Knip / Unlisted dependencies::js-yaml in apps/backend/index.ts
::error file=apps/frontend/index.ts,line=3,endLine=3,col=19,endColumn=19,title=✂️ Knip / Unlisted dependencies::vanilla-js in apps/frontend/index.ts
::error file=packages/tools/tsconfig.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Unlisted dependencies::@fixtures/workspaces__tsconfig in packages/tools/tsconfig.json
Unused exports (1)
::error file=packages/tools/utils.ts,line=3,endLine=3,col=14,endColumn=14,title=✂️ Knip / Unused exports::helperFn in packages/tools/utils.ts
Unused exported types (1)
::error file=packages/shared/types.ts,line=3,endLine=3,col=13,endColumn=13,title=✂️ Knip / Unused exported types::UnusedEnum in packages/shared/types.ts
Configuration hints (4)
::notice file=apps/backend/package.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Configuration hints::Package entry file not found in apps/backend/package.json: ./index.js
::notice file=apps/frontend/package.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Configuration hints::Package entry file not found in apps/frontend/package.json: ./index.js
::notice file=packages/shared/package.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Configuration hints::Package entry file not found in packages/shared/package.json: ./index.js
::notice file=packages/tools/package.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Configuration hints::Package entry file not found in packages/tools/package.json: ./index.js`;
  if (actual !== expected) showDiff(actual, expected);
  assert.equal(actual, expected);
});

test('knip --reporter github-actions (workspaces: config hints disabled)', () => {
  const actual = exec('knip --reporter github-actions --no-config-hints', { cwd: workspacesCwd }).stdout;
  const expected = `Unused files (1)
::error file=docs/dangling.ts,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Unused files::docs/dangling.ts
Unused dependencies (4)
::error file=apps/backend/package.json,line=7,endLine=7,col=6,endColumn=6,title=✂️ Knip / Unused dependencies::picomatch in apps/backend/package.json
::error file=apps/backend/package.json,line=8,endLine=8,col=6,endColumn=6,title=✂️ Knip / Unused dependencies::next in apps/backend/package.json
::error file=package.json,line=11,endLine=11,col=6,endColumn=6,title=✂️ Knip / Unused dependencies::minimist in package.json
::error file=package.json,line=13,endLine=13,col=6,endColumn=6,title=✂️ Knip / Unused dependencies::zod in package.json
Unlisted dependencies (4)
::error file=apps/backend/index.ts,line=3,endLine=3,col=24,endColumn=24,title=✂️ Knip / Unlisted dependencies::globby in apps/backend/index.ts
::error file=apps/backend/index.ts,line=4,endLine=4,col=18,endColumn=18,title=✂️ Knip / Unlisted dependencies::js-yaml in apps/backend/index.ts
::error file=apps/frontend/index.ts,line=3,endLine=3,col=19,endColumn=19,title=✂️ Knip / Unlisted dependencies::vanilla-js in apps/frontend/index.ts
::error file=packages/tools/tsconfig.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Unlisted dependencies::@fixtures/workspaces__tsconfig in packages/tools/tsconfig.json
Unused exports (1)
::error file=packages/tools/utils.ts,line=3,endLine=3,col=14,endColumn=14,title=✂️ Knip / Unused exports::helperFn in packages/tools/utils.ts
Unused exported types (1)
::error file=packages/shared/types.ts,line=3,endLine=3,col=13,endColumn=13,title=✂️ Knip / Unused exported types::UnusedEnum in packages/shared/types.ts`;
  if (actual !== expected) showDiff(actual, expected);
  assert.equal(actual, expected);
});

test('knip --reporter github-actions (workspaces: config hints as errors)', () => {
  const actual = exec('knip --reporter github-actions --treat-config-hints-as-errors', { cwd: workspacesCwd }).stdout;
  const expected = `Unused files (1)
::error file=docs/dangling.ts,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Unused files::docs/dangling.ts
Unused dependencies (4)
::error file=apps/backend/package.json,line=7,endLine=7,col=6,endColumn=6,title=✂️ Knip / Unused dependencies::picomatch in apps/backend/package.json
::error file=apps/backend/package.json,line=8,endLine=8,col=6,endColumn=6,title=✂️ Knip / Unused dependencies::next in apps/backend/package.json
::error file=package.json,line=11,endLine=11,col=6,endColumn=6,title=✂️ Knip / Unused dependencies::minimist in package.json
::error file=package.json,line=13,endLine=13,col=6,endColumn=6,title=✂️ Knip / Unused dependencies::zod in package.json
Unlisted dependencies (4)
::error file=apps/backend/index.ts,line=3,endLine=3,col=24,endColumn=24,title=✂️ Knip / Unlisted dependencies::globby in apps/backend/index.ts
::error file=apps/backend/index.ts,line=4,endLine=4,col=18,endColumn=18,title=✂️ Knip / Unlisted dependencies::js-yaml in apps/backend/index.ts
::error file=apps/frontend/index.ts,line=3,endLine=3,col=19,endColumn=19,title=✂️ Knip / Unlisted dependencies::vanilla-js in apps/frontend/index.ts
::error file=packages/tools/tsconfig.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Unlisted dependencies::@fixtures/workspaces__tsconfig in packages/tools/tsconfig.json
Unused exports (1)
::error file=packages/tools/utils.ts,line=3,endLine=3,col=14,endColumn=14,title=✂️ Knip / Unused exports::helperFn in packages/tools/utils.ts
Unused exported types (1)
::error file=packages/shared/types.ts,line=3,endLine=3,col=13,endColumn=13,title=✂️ Knip / Unused exported types::UnusedEnum in packages/shared/types.ts
Configuration hints (4)
::error file=apps/backend/package.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Configuration hints::Package entry file not found in apps/backend/package.json: ./index.js
::error file=apps/frontend/package.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Configuration hints::Package entry file not found in apps/frontend/package.json: ./index.js
::error file=packages/shared/package.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Configuration hints::Package entry file not found in packages/shared/package.json: ./index.js
::error file=packages/tools/package.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Configuration hints::Package entry file not found in packages/tools/package.json: ./index.js`;
  if (actual !== expected) showDiff(actual, expected);
  assert.equal(actual, expected);
});

const nuxtCwd = resolve('fixtures/plugins/nuxt');

test('knip --reporter github-actions (nuxt: unused files, export and dep)', () => {
  const actual = exec('knip --reporter github-actions', { cwd: nuxtCwd }).stdout;
  const expected = `Unused files (2)
::error file=middleware/helpers/unused.js,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Unused files::middleware/helpers/unused.js
::error file=plugins/helpers/unused.js,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Unused files::plugins/helpers/unused.js
Unused dependencies (1)
::error file=package.json,line=13,endLine=13,col=6,endColumn=6,title=✂️ Knip / Unused dependencies::vue in package.json
Unused exports (1)
::error file=utils/fn.ts,line=3,endLine=3,col=14,endColumn=14,title=✂️ Knip / Unused exports::unused in utils/fn.ts`;
  if (actual !== expected) showDiff(actual, expected);
  assert.equal(actual, expected);
});

const configHintsCwd = resolve('fixtures/tags-hints/configuration-hints');

test('knip --reporter github-actions (configuration hints)', () => {
  const actual = exec('knip --reporter github-actions', { cwd: configHintsCwd }).stdout;
  const expected = `Unused files (1)
::error file=src/entry.js,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Unused files::src/entry.js
Configuration hints (2)
::notice file=knip.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Configuration hints::Remove unused knip.json → entry, or move to "workspaces": [src/entry.js]
::notice file=knip.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Configuration hints::Remove unused knip.json → project, or move to "workspaces": [src/**]`;
  if (actual !== expected) showDiff(actual, expected);
  assert.equal(actual, expected);
});

test('knip --reporter github-actions --no-config-hints', () => {
  const actual = exec('knip --reporter github-actions --no-config-hints', { cwd: configHintsCwd }).stdout;
  const expected = `Unused files (1)
::error file=src/entry.js,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Unused files::src/entry.js`;
  if (actual !== expected) showDiff(actual, expected);
  assert.equal(actual, expected);
});

const configHints2Cwd = resolve('fixtures/tags-hints/configuration-hints2');

test('knip --reporter github-actions (configuration hints 2)', () => {
  const actual = exec('knip --reporter github-actions', { cwd: configHints2Cwd }).stdout;
  const expected = `Configuration hints (6)
::notice file=knip.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Configuration hints::Refine knip.json → (root) → entry pattern (no matches): lib/index.js
::notice file=knip.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Configuration hints::Refine knip.json → (root) → project pattern (no matches): lib/**
::notice file=knip.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Configuration hints::Refine knip.json → packages/lib → entry pattern (no matches): missing.js
::notice file=knip.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Configuration hints::Refine knip.json → packages/lib → project pattern (no matches): generated/**
::notice file=knip.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Configuration hints::Remove unused knip.json → entry, or move to "workspaces": [src/entry.js, …]
::notice file=knip.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Configuration hints::Remove unused knip.json → project, or move to "workspaces": [src/**]`;
  if (actual !== expected) showDiff(actual, expected);
  assert.equal(actual, expected);
});

const treatConfigHintsAsErrorsCwd = resolve('fixtures/treat-config-hints-as-errors');

test('knip --reporter github-actions --treat-config-hints-as-errors', () => {
  const actual = exec('knip --reporter github-actions --treat-config-hints-as-errors', {
    cwd: treatConfigHintsAsErrorsCwd,
  }).stdout;
  const expected = `Configuration hints (1)
::error file=package.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Configuration hints::Remove from package.json → knip → ignoreDependencies: pineapple`;
  if (actual !== expected) showDiff(actual, expected);
  assert.equal(actual, expected);
});

const treatConfigHintsAsErrors2Cwd = resolve('fixtures/treat-config-hints-as-errors2');

test('knip --reporter github-actions (treatConfigHintsAsErrors: true)', () => {
  const actual = exec('knip --reporter github-actions', { cwd: treatConfigHintsAsErrors2Cwd }).stdout;
  const expected = `Configuration hints (1)
::error file=package.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Configuration hints::Remove from package.json → knip → ignoreDependencies: bananas`;
  if (actual !== expected) showDiff(actual, expected);
  assert.equal(actual, expected);
});

test('knip --reporter github-actions (configuration hints without colors)', () => {
  const actual = exec('knip --reporter github-actions', {
    cwd: treatConfigHintsAsErrors2Cwd,
    env: { NO_COLOR: undefined, FORCE_COLOR: '1' },
  }).stdout;
  const expected = `Configuration hints (1)
::error file=package.json,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Configuration hints::Remove from package.json → knip → ignoreDependencies: bananas`;
  if (actual !== expected) showDiff(actual, expected);
  assert.equal(actual, expected);
});

const treatTagHintsAsErrorsCwd = resolve('fixtures/treat-tag-hints-as-errors');

test('knip --reporter github-actions --treat-tag-hints-as-errors', () => {
  const actual = exec('knip --reporter github-actions --treat-tag-hints-as-errors', {
    cwd: treatTagHintsAsErrorsCwd,
  }).stdout;
  const expected = `Tag hints (1)
::error file=module.ts,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Tag hints::Unused tag in module.ts: greeting → @internal`;
  if (actual !== expected) showDiff(actual, expected);
  assert.equal(actual, expected);
});

const treatTagHintsAsErrors2Cwd = resolve('fixtures/treat-tag-hints-as-errors2');

test('knip --reporter github-actions (treatTagHintsAsErrors: true)', () => {
  const actual = exec('knip --reporter github-actions', { cwd: treatTagHintsAsErrors2Cwd }).stdout;
  const expected = `Tag hints (1)
::error file=module.ts,line=1,endLine=1,col=1,endColumn=1,title=✂️ Knip / Tag hints::Unused tag in module.ts: greeting → @internal`;
  if (actual !== expected) showDiff(actual, expected);
  assert.equal(actual, expected);
});
