export type PluginOptions = {
  path?: string;
  preset?: string;
  config?: string;
  execCwd?: string;
  cmd?: string;
  [command: `${string}Cmd`]: string | undefined;
};

type Step =
  | 'verifyConditions'
  | 'analyzeCommits'
  | 'verifyRelease'
  | 'generateNotes'
  | 'prepare'
  | 'publish'
  | 'addChannel'
  | 'success'
  | 'fail';

type Plugin = string | [string, PluginOptions?] | PluginOptions;

export type SemanticReleaseConfig = PluginOptions & {
  extends?: string | string[];
  plugins?: Plugin[];
} & { [step in Step]?: Plugin | Plugin[] };
