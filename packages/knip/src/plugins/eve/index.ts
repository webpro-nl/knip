import type { Plugin, ResolveConfig } from '../../types/config.ts';
import { toEntry } from '../../util/input.ts';
import { join } from '../../util/path.ts';

// https://eve.dev/docs/reference/agent-files
// https://eve.dev/docs/extensions

const title = 'eve';

const enablers = ['eve'];

const extensions = '{js,jsx,ts,tsx,mjs,cjs,mts,cts}';

const agentRoots = '{,agent/,agents/*/,agents/*/agent/}';

const nestedSubagents = '+(subagents/*/|extensions/*/subagents/*/)';

const subagentRoots = `${agentRoots}${nestedSubagents}`;

const extensionMounts = `{${agentRoots},${subagentRoots}}extensions/*`;

const rootAgentFileNames = '{agent,instructions,instrumentation,memory,sandbox}';

const rootAgentDirectories = '{channels,connections,hooks,skills,tools,schedules}';

const subagentFileNames = '{agent,instructions,memory,sandbox}';

const subagentDirectories = '{connections,hooks,skills,tools}';

const config = ['package.json'];

const entry = ['{evals,agents/*/evals}/evals.config.ts', '{evals,agents/*/evals}/**/*.eval.ts'];

const getSubagentPatterns = (roots: string) => [
  `${roots}subagents/*.${extensions}`,
  `${roots}${subagentFileNames}.${extensions}`,
  `${roots}{instructions,memory}/*.${extensions}`,
  `${roots}sandbox/sandbox.${extensions}`,
  `${roots}sandbox/workspace/**/*.${extensions}`,
  `${roots}${subagentDirectories}/**/*.${extensions}`,
];

const getExtensionPatterns = (roots: string) => [
  `${roots}{extension,instructions}.${extensions}`,
  `${roots}instructions/*.${extensions}`,
  `${roots}${rootAgentDirectories}/**/*.${extensions}`,
  `${roots}subagents/*.${extensions}`,
];

const production = [
  `${agentRoots}${rootAgentFileNames}.${extensions}`,
  `${agentRoots}{instructions,instrumentation,memory}/*.${extensions}`,
  `${agentRoots}sandbox/sandbox.${extensions}`,
  `${agentRoots}sandbox/workspace/**/*.${extensions}`,
  `${agentRoots}${rootAgentDirectories}/**/*.${extensions}`,
  `${agentRoots}subagents/*.${extensions}`,
  ...getSubagentPatterns(subagentRoots),
  `${extensionMounts}.${extensions}`,
  ...getExtensionPatterns(`${extensionMounts}/`),
];

const extensionPackagePatterns = [
  ...getExtensionPatterns(''),
  ...getSubagentPatterns(nestedSubagents),
  `${nestedSubagents}extensions/*.${extensions}`,
  ...getExtensionPatterns(`${nestedSubagents}extensions/*/`),
];

const resolveConfig: ResolveConfig<{ extension?: { source?: string } }> = ({ extension }) => {
  const source = extension?.source;
  return source ? extensionPackagePatterns.map(id => toEntry(join(source, id), { production: true })) : [];
};

const plugin: Plugin = {
  title,
  enablers,
  config,
  entry,
  production,
  resolveConfig,
};

export default plugin;
