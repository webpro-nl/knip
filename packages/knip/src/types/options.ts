export interface Options {
  cacheLocation: string;
  cwd: string;
  excludedIssueTypes: string[];
  fixTypes: string[];
  gitignore: boolean;
  includedIssueTypes: string[];
  isCache: boolean;
  isDebug: boolean;
  isDependenciesShorthand: boolean;
  isExportsShorthand: boolean;
  isFilesShorthand: boolean;
  isFix: boolean;
  isFormat: boolean;
  isIncludeEntryExports: boolean;
  isIncludeSubpathExports: boolean;

  isProduction: boolean;
  isRemoveFiles: boolean;
  isSession: boolean;
  isShowProgress: boolean;
  isStrict: boolean;
  isUseTscFiles: boolean;
  isWatch: boolean;
  noSuppressions: boolean;
  tags: string[];
  tsConfigFile: string | undefined;
  workspace: string | string[] | undefined;
}

export type Tags = [string[], string[]];
