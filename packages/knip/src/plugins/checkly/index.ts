import type { Args } from '../../types/args.ts';
import type { Plugin, RegisterVisitors, ResolveFromAST } from '../../types/config.ts';
import { collectPropertyValues } from '../../typescript/ast-helpers.ts';
import { type Input, toConfig, toEntry } from '../../util/input.ts';
import { createEntrypointVisitor } from './visitors/entrypoint.ts';

// https://www.checklyhq.com/docs/cli/project-structure/
// https://github.com/checkly/checkly-cli/blob/10.15.2/packages/cli/src/services/checkly-config-loader.ts
// https://github.com/checkly/checkly-cli/blob/10.15.2/packages/cli/src/services/project-parser.ts
// https://github.com/checkly/checkly-cli/blob/10.15.2/packages/cli/src/constructs/construct.ts

const title = 'Checkly';

const enablers = ['checkly'];

const config = ['checkly.config.{ts,mts,cts,js,mjs,cjs}'];

const entry = ['**/*.check.{js,ts}'];

// Constructs in the config file, such as alert channels, throw when loaded outside the Checkly CLI
const resolveFromAST: ResolveFromAST = (program, { configFileDir }) => {
  const checkMatch = collectPropertyValues(program, 'checkMatch');
  const patterns = [...(checkMatch.size > 0 ? checkMatch : entry), ...collectPropertyValues(program, 'testMatch')];
  for (const id of collectPropertyValues(program, 'ignoreDirectoriesMatch')) patterns.push(`!${id}`);

  const inputs: Input[] = patterns.map(id => toEntry(id, { dir: configFileDir }));
  for (const id of collectPropertyValues(program, 'playwrightConfigPath')) inputs.push(toConfig('playwright', id));
  return inputs;
};

const registerVisitors: RegisterVisitors = ({ ctx, registerVisitor }) => {
  registerVisitor(createEntrypointVisitor(ctx));
};

const args: Args = {
  config: true,
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  entry,
  resolveFromAST,
  registerVisitors,
  args,
};

export default plugin;
