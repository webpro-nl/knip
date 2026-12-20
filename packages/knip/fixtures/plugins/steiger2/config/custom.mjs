import { createPlugin } from '@steiger/toolkit';
import { defineConfig } from 'steiger';

export default defineConfig([createPlugin({ meta: { name: 'custom', version: '0.0.0' }, ruleDefinitions: [] })]);
