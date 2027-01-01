import assert from 'node:assert/strict';
import test from 'node:test';
import { markdownAutoImportCompiler, vueAutoImportCompiler } from '../../src/plugins/_vue/auto-import.ts';
import astroCompiler from '../../src/plugins/astro/compiler.ts';

test('A Vue component without a default export in its script gets one', () => {
  const source = `<script setup lang="ts">
export interface Props {
  label: string;
}
defineProps<Props>();
</script>

<template><button>{{ label }}</button></template>`;

  assert.equal(
    vueAutoImportCompiler(source, '/Button.vue'),
    '\nexport interface Props {\n  label: string;\n}\ndefineProps<Props>();\n\n/** @public */ export default {};'
  );
});

test('A Vue component keeps the default export of its script', () => {
  const source = `<script>
export default { name: 'Panel' };
</script>`;

  assert.equal(vueAutoImportCompiler(source, '/Panel.vue'), "\nexport default { name: 'Panel' };\n");
});

test('An Astro component gets a default export', () => {
  const source = `---
export interface Props {
  title: string;
}
---

<h1>Title</h1>`;

  assert.equal(
    astroCompiler(source, '/Card.astro'),
    'export interface Props {\n  title: string;\n}\n/** @public */ export default {};'
  );
});

test('A Markdown file compiled to a Vue component gets a default export', () => {
  const source = `# Guide

<script setup lang="ts">
export type Level = 'info' | 'warn';
</script>`;

  assert.equal(
    markdownAutoImportCompiler(source, '/guide.md'),
    "\nexport type Level = 'info' | 'warn';\n\n/** @public */ export default {};"
  );
});
