import assert from 'node:assert/strict';
import test from 'node:test';
import { PluginEntries } from '../../src/plugins.ts';

test('Enable each plugin through enablers or isEnabled, unless it only parses arguments', () => {
  const neverEnabled = [];
  for (const [pluginName, plugin] of PluginEntries) {
    if (typeof plugin.isEnabled === 'function') continue;
    if (Array.isArray(plugin.enablers) && plugin.enablers.length > 0) continue;
    if (plugin.args && Object.keys(plugin).every(key => key === 'title' || key === 'args')) continue;
    neverEnabled.push(pluginName);
  }
  assert.deepEqual(neverEnabled, []);
});
