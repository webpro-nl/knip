import picomatch from 'picomatch';
import type { UnusedIgnorePattern } from './configuration-hints.ts';
import { ROOT_WORKSPACE_NAME } from './constants.ts';
import type { IgnoreIssues } from './types/config.ts';
import type { ConfigurationHint, ConfigurationHints, Issue, IssueType, Rules, TagHint } from './types/issues.ts';
import { partition } from './util/array.ts';
import type { MainOptions } from './util/create-options.ts';
import { initCounters, initIssues } from './util/issue-initializers.ts';
import { relative } from './util/path.ts';
import type { WorkspaceFilePathFilter } from './util/workspace-file-filter.ts';

const createMatcher = (patterns: Set<string>) => {
  const [negated, positive] = partition(patterns, p => p[0] === '!');
  if (positive.length === 0) {
    if (negated.length === 0) return () => false;
    return picomatch(negated, { dot: true });
  }
  return picomatch(positive, { dot: true, ignore: negated.map(p => p.slice(1)) });
};

type IgnorePatternEntry = { pattern: string; id: string; workspaceName?: string; configKey?: string };

export type CollectorIssues = ReturnType<IssueCollector['getIssues']>;

/**
 * - Collects issues and counts them
 * - Hands them out, to be consumed by reporters
 */
export class IssueCollector {
  private cwd: string;
  private rules: Rules;
  private workspaceFilter: (filePath: string) => boolean;
  private issues = initIssues();
  private counters = initCounters();
  private referencedFiles = new Set<string>();
  private configurationHintCandidates: ConfigurationHints = new Map();
  private configurationHints: ConfigurationHint[] = [];
  private tagHints = new Set<TagHint>();
  private hasConfigLoadErrors = false;
  private ignorePatterns = new Set<string>();
  private ignoreFilesPatterns = new Set<string>();
  private isMatch: (filePath: string) => boolean;
  private isFileMatch: (filePath: string) => boolean;
  private issueMatchers: Map<IssueType, (filePath: string) => boolean> = new Map();
  private isTrackUnusedIgnorePatterns: boolean;
  private unusedIgnorePatterns: Map<string, UnusedIgnorePattern> = new Map();
  private unusedIgnoreFilesPatterns: Map<string, UnusedIgnorePattern> = new Map();
  private selectedWorkspaces: Set<string> | undefined;

  constructor(options: MainOptions) {
    this.cwd = options.cwd;
    this.rules = options.rules;
    this.workspaceFilter = () => true;
    this.isMatch = () => false;
    this.isFileMatch = () => false;
    this.isTrackUnusedIgnorePatterns = !options.isDisableConfigHints;
  }

  setWorkspaceFilter(workspaceFilePathFilter: WorkspaceFilePathFilter | undefined) {
    if (workspaceFilePathFilter) this.workspaceFilter = workspaceFilePathFilter;
  }

  setSelectedWorkspaces(selectedWorkspaces: Set<string> | undefined) {
    this.selectedWorkspaces = selectedWorkspaces;
  }

  private collectIgnorePatterns(
    entries: IgnorePatternEntry[],
    patterns: Set<string>,
    unused: typeof this.unusedIgnorePatterns,
    type: 'ignore' | 'ignoreFiles'
  ) {
    for (const entry of entries) {
      patterns.add(entry.pattern);
      if (!this.isTrackUnusedIgnorePatterns) continue;
      if (entry.pattern.startsWith('!')) continue;
      const { id: identifier, workspaceName, configKey } = entry;
      const hint: ConfigurationHint = configKey
        ? { type, identifier, workspaceName, configKey }
        : { type, identifier, workspaceName };
      const tracked = unused.get(entry.pattern);
      if (!tracked) {
        unused.set(entry.pattern, { hints: [hint], isMatch: picomatch(entry.pattern, { dot: true }) });
      } else if (
        entry.workspaceName &&
        entry.workspaceName !== ROOT_WORKSPACE_NAME &&
        !tracked.hints.some(h => h.workspaceName === entry.workspaceName)
      ) {
        tracked.hints.push(hint);
      }
    }
    return createMatcher(patterns);
  }

  addIgnorePatterns(entries: IgnorePatternEntry[]) {
    this.isMatch = this.collectIgnorePatterns(entries, this.ignorePatterns, this.unusedIgnorePatterns, 'ignore');
  }

  addIgnoreFilesPatterns(entries: IgnorePatternEntry[]) {
    this.isFileMatch = this.collectIgnorePatterns(
      entries,
      this.ignoreFilesPatterns,
      this.unusedIgnoreFilesPatterns,
      'ignoreFiles'
    );
  }

  private markUsedPatterns(filePath: string, unused: typeof this.unusedIgnorePatterns) {
    if (unused.size === 0) return;
    for (const [pattern, { isMatch }] of unused) {
      if (isMatch(filePath)) unused.delete(pattern);
    }
  }

  setIgnoreIssues(ignoreIssues?: IgnoreIssues) {
    if (!ignoreIssues) return;

    // Pre-compile matchers for each issue type
    const issueTypePatterns = new Map<IssueType, string[]>();
    for (const [pattern, issueTypes] of Object.entries(ignoreIssues)) {
      for (const issueType of issueTypes) {
        if (!issueTypePatterns.has(issueType)) {
          issueTypePatterns.set(issueType, []);
        }
        issueTypePatterns.get(issueType)?.push(pattern);
      }
    }

    for (const [issueType, patterns] of issueTypePatterns) {
      this.issueMatchers.set(issueType, picomatch(patterns, { dot: true }));
    }
  }

  private shouldIgnoreIssue(relativePath: string, issueType: IssueType): boolean {
    const matcher = this.issueMatchers.get(issueType);
    if (!matcher) return false;
    return matcher(relativePath);
  }

  isIgnored(relativePath: string, issueType: IssueType) {
    if (this.isMatch(relativePath)) {
      this.markUsedPatterns(relativePath, this.unusedIgnorePatterns);
      return true;
    }
    return this.shouldIgnoreIssue(relativePath, issueType);
  }

  addFileCounts({ processed, unused }: { processed: number; unused: number }) {
    this.counters.processed += processed;
    this.counters.total += processed + unused;
  }

  addReferencedFile(filePath: string) {
    this.referencedFiles.add(filePath);
  }

  addFilesIssues(filePaths: string[]) {
    for (const filePath of filePaths) {
      if (!this.workspaceFilter(filePath)) continue;
      if (this.referencedFiles.has(filePath)) continue;
      const symbol = relative(this.cwd, filePath);
      if (this.isMatch(symbol)) {
        this.markUsedPatterns(symbol, this.unusedIgnorePatterns);
        continue;
      }
      if (this.isFileMatch(symbol)) {
        this.markUsedPatterns(symbol, this.unusedIgnoreFilesPatterns);
        continue;
      }
      if (this.shouldIgnoreIssue(symbol, 'files')) continue;

      this.issues.files[symbol] = {
        [symbol]: { type: 'files', filePath, symbol, workspace: '', severity: this.rules.files, fixes: [] },
      };

      this.counters.files++;
      this.counters.processed++;
    }
  }

  addIssue(issue: Issue) {
    if (!this.workspaceFilter(issue.filePath)) return;
    const key = relative(this.cwd, issue.filePath);
    if (this.isIgnored(key, issue.type)) return;
    if (this.rules[issue.type] === 'off') return;
    issue.severity = this.rules[issue.type];
    const issues = this.issues[issue.type];
    issues[key] = issues[key] ?? Object.create(null);
    const symbol = issue.parentSymbol ? `${issue.parentSymbol}.${issue.symbol}` : issue.symbol;
    if (!issues[key][symbol]) {
      issues[key][symbol] = issue;
      this.counters[issue.type]++;
    }
    return true;
  }

  addConfigurationHint(issue: ConfigurationHint) {
    if (this.selectedWorkspaces) {
      const workspaceName = issue.workspaceName ?? ROOT_WORKSPACE_NAME;
      if (workspaceName === ROOT_WORKSPACE_NAME || !this.selectedWorkspaces.has(workspaceName)) return;
    }
    this.configurationHintCandidates.set(`${issue.workspaceName}::${issue.type}::${issue.identifier}`, issue);
  }

  getConfigurationHintCandidates() {
    return this.configurationHintCandidates.values();
  }

  setConfigurationHints(hints: ConfigurationHint[]) {
    this.configurationHints = hints;
  }

  addTagHint(issue: TagHint) {
    this.tagHints.add(issue);
  }

  addConfigLoadError() {
    this.hasConfigLoadErrors = true;
  }

  purge() {
    const unusedFiles = new Set<string>();
    for (const issues of Object.values(this.issues.files)) {
      for (const issue of Object.values(issues)) unusedFiles.add(issue.filePath);
    }
    this.issues = initIssues();
    this.counters = initCounters();
    this.tagHints.clear();
    return unusedFiles;
  }

  getIssues() {
    return {
      issues: this.issues,
      counters: this.counters,
      tagHints: this.tagHints,
      configurationHints: this.configurationHints,
      hasConfigLoadErrors: this.hasConfigLoadErrors,
    };
  }

  getUnusedIgnorePatterns() {
    return [...this.unusedIgnorePatterns.values(), ...this.unusedIgnoreFilesPatterns.values()];
  }

  // Retain issues from `handleInput` that would otherwise get lost between analysis runs (e.g. in watch mode)
  private retainedIssues: Issue[] = [];
  retainIssue(issue: Issue) {
    this.retainedIssues.push(issue);
  }
  getRetainedIssues() {
    return this.retainedIssues;
  }
}
