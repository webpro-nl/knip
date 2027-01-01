import assert from 'node:assert/strict';
import test from 'node:test';
import mise from '../../src/plugins/mise/index.ts';
import { createPluginOptions } from '../helpers/plugin-options.ts';

test('Keep normalized Windows task paths and explicit entry files rooted in their task directory', async () => {
  const directories: (string | undefined)[] = [];
  assert(mise.resolveConfig);
  const inputs = await mise.resolveConfig(
    { tasks: { check: { dir: 'packages/web', run: './scripts/check.ts' } } },
    {
      ...createPluginOptions('mise', 'C:/project', 'C:/project/.config/mise/config.toml'),
      getInputsFromScripts: (_scripts, options) => {
        directories.push(options?.cwd);
        return [{ type: 'entry', specifier: './scripts/check.ts' }];
      },
    }
  );

  assert.deepEqual(directories, ['C:/project/packages/web']);
  assert.deepEqual(inputs, [{ type: 'entry', specifier: './scripts/check.ts', dir: 'C:/project/packages/web' }]);
});
