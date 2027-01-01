import type { Args } from '../../types/args.ts';
import type { Plugin } from '../../types/config.ts';
import { toEntry } from '../../util/input.ts';
import { join } from '../../util/path.ts';

// https://vitepress.dev/
// https://vitepress.dev/reference/cli
// https://vitepress.dev/guide/routing#dynamic-routes

const title = 'VitePress';

const enablers = ['vitepress'];

const vitepressEntry = [
  '.vitepress/config.{js,ts,mjs,mts,cjs,cts}',
  '.vitepress/config/index.{js,ts,mjs,mts,cjs,cts}',
  '.vitepress/theme/index.{js,ts,mjs,mts}',
];

// https://vitepress.dev/guide/data-loading
// https://github.com/vuejs/vitepress/blob/main/src/node/plugins/staticDataPlugin.ts
const loaderMatcher = /\.data\.m?[jt]s$/;

const registerVisitors: Plugin['registerVisitors'] = ({ ctx, registerVisitor }) =>
  registerVisitor({
    Program() {
      if (loaderMatcher.test(ctx.filePath)) ctx.markExportRegistered('default');
    },
  });

// Paths loaders sit next to a page with a route parameter in its file name or a directory
const entry = [...vitepressEntry, '**/*\\[*\\]*.paths.{js,ts,mjs,mts}', '**/*\\[*\\]*/**/*.paths.{js,ts,mjs,mts}'];

const commands = new Set(['dev', 'build', 'preview', 'serve']);

const args: Args = {
  resolveInputs: parsed => {
    const [command, root] = parsed._;
    const inputs = [];
    if (root && commands.has(command)) for (const pattern of vitepressEntry) inputs.push(toEntry(join(root, pattern)));
    return inputs;
  },
};

const plugin: Plugin = {
  title,
  enablers,
  registerVisitors,
  entry,
  args,
};

export default plugin;
