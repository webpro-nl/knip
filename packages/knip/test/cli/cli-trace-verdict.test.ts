import assert from 'node:assert/strict';
import test from 'node:test';
import { exec } from '../helpers/exec.ts';
import { resolve } from '../helpers/resolve.ts';

test('trace marks an entry-reexported (public) export as referenced, not unused', () => {
  const cwd = resolve('fixtures/entry/include-entry-reexports');
  const actual = exec('knip --trace', { cwd }).stdout;
  assert.match(actual, /module-b\.mjs:identifierB\n└── \(no imports found\) ✓/);
  assert.doesNotMatch(actual, /identifierB\n└── \(no imports found\) ✗/);
});

test('trace marks a reported namespace-export as unused', () => {
  const cwd = resolve('fixtures/imports/namespace-with-nsexports');
  const actual = exec('knip --trace-export identifier31 --trace-file namespace3.ts', { cwd }).stdout;
  assert.equal(actual, 'namespace3.ts:identifier31\n└── (no imports found) ✗');
});

test('trace member markers match the report (whole-enum reference keeps members used)', () => {
  const cwd = resolve('fixtures/types/enum-members');
  const category = exec('knip --trace-export Category --trace-file members.ts', { cwd }).stdout;
  assert.match(category, /members: \[Ambient ✓, Playback ✓\]/);
  const myEnum = exec('knip --trace-export MyEnum --trace-file members.ts', { cwd }).stdout;
  assert.match(myEnum, /members: \[A_UsedExternal ✓, B_Unused ✗, C_UsedInternal ✓, D-Key ✗\]/);
});

test('trace marks re-export leaves and distinguishes unused from @knipignore-tagged', () => {
  const cwd = resolve('fixtures/namespaces/barrel-namespace-chain');
  const unused = exec('knip --trace-export unusedExport --trace-file protocol.ts', { cwd }).stdout;
  assert.match(unused, /lib\.ts:reExportNS\[server\.protocol\.unusedExport\] ✗/);
  const tagged = exec('knip --trace-export taggedExport --trace-file protocol.ts', { cwd }).stdout;
  assert.match(tagged, /lib\.ts:reExportNS\[server\.protocol\.taggedExport\] ✓/);
});

test('trace names the used export that refers to an export without imports', () => {
  const cwd = resolve('fixtures/ignore-exports-used-in-file/typeof-class');
  const actual = exec('knip --trace-file src/api.ts', { cwd }).stdout;
  const expected = `src/api.ts:Collection
└── src/index.ts:import[Collection] ⎆ ✓
      refs: [Collection]
src/api.ts:createTree
└── src/index.ts:import[createTree] ⎆ ✓
src/api.ts:Leaf
└── src/api.ts:referencedIn[Collection] ✓
src/api.ts:logger
└── src/api.ts:referencedIn[setLogger] ✓
src/api.ts:Node
└── src/api.ts:referencedIn[Walker] ✓
src/api.ts:setLogger
└── src/index.ts:import[setLogger] ⎆ ✓
src/api.ts:TreeLeaf
└── (no imports found) ✗
src/api.ts:TreeNode
└── src/api.ts:referencedIn[createTree] ✓
src/api.ts:Walker
└── (used in file) ✓`;
  assert.equal(actual, expected);
});

test('trace skips an unused export that refers to the traced export', () => {
  const cwd = resolve('fixtures/types/type-visibility');
  const actual = exec('knip --trace-export SharedConfig --trace-file src/lib.ts', { cwd }).stdout;
  assert.equal(actual, 'src/lib.ts:SharedConfig\n└── src/lib.ts:referencedIn[configure] ✓');
});

test('trace names the used export at the end of a chain of referring exports', () => {
  const cwd = resolve('fixtures/types/type-visibility');
  const actual = exec('knip --trace-export RetryOptions --trace-file src/lib.ts', { cwd }).stdout;
  assert.equal(actual, 'src/lib.ts:RetryOptions\n└── src/lib.ts:referencedIn[setRetry] ✓');
});

test('trace names the export of an entry file that refers to an export without imports', () => {
  const cwd = resolve('fixtures/types/type-in-re-exported-value');
  const actual = exec('knip --trace-export Fruit --trace-file fruit.ts', { cwd }).stdout;
  assert.equal(actual, 'fruit.ts:Fruit\n└── fruit.ts:referencedIn[pickFruit] ✓');
});

test('trace reports signature exports as unused with includeExportsUsedInSignatures', () => {
  const cwd = resolve('fixtures/types/include-exports-used-in-signatures');
  const actual = exec('knip --config knip.root.json --trace-export ClientOptions --trace-file packages/app/values.ts', {
    cwd,
  }).stdout;
  assert.equal(actual, 'packages/app/values.ts:ClientOptions\n└── (no imports found) ✗');
});

test('trace names the registration that keeps a custom element without imports', () => {
  const cwd = resolve('fixtures/language/custom-elements');
  const actual = exec('knip --trace-file dts-chain-element.ts', { cwd }).stdout;
  const expected = `dts-chain-element.ts:DtsChainElement
└── (registered custom element) ✓
dts-chain-element.ts:ElementConfig
└── dts-chain-element.ts:referencedIn[DtsChainElement] ✓`;
  assert.equal(actual, expected);
});
