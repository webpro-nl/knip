const { createPlugin } = require('@steiger/toolkit');
const { defineConfig } = require('steiger');

module.exports = defineConfig([createPlugin({ meta: { name: 'alt', version: '0.0.0' }, ruleDefinitions: [] })]);
