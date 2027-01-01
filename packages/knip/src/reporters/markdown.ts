import type { Entries } from '../types/entries.ts';
import type { InternalReporterOptions, Issue } from '../types/issues.ts';
import { relative } from '../util/path.ts';
import { getConfigurationHintRows } from './util/configuration-hints.ts';
import { flattenIssues, getIssueTypeTitle } from './util/util.ts';

export default (options: InternalReporterOptions) => {
  const { report, issues, cwd, write } = options;
  const lines: string[] = ['# Knip report\n'];

  const getFilePath = (issue: Issue) => {
    if (!(issue.line && issue.col)) return relative(cwd, issue.filePath);
    return `${relative(cwd, issue.filePath)}:${issue.line}:${issue.col}`;
  };
  const getSymbol = (issue: Issue) => issue.symbol.replaceAll('|', '\\|');
  const sortLongestSymbol = (a: Issue, b: Issue) => getSymbol(b).length - getSymbol(a).length;
  const sortLongestFilePath = (a: Issue, b: Issue) => getFilePath(b).length - getFilePath(a).length;

  for (const [reportType, isReportType] of Object.entries(report) as Entries<typeof report>) {
    if (isReportType) {
      const title = getIssueTypeTitle(reportType);
      const issuesForType = flattenIssues(issues[reportType]);

      if (issuesForType.length > 0) {
        lines.push(`## ${title} (${issuesForType.length})\n`);
        const longestSymbol = getSymbol(issuesForType.sort(sortLongestSymbol)[0]).length;
        const sortedByFilePath = issuesForType.sort(sortLongestFilePath);
        const longestFilePath = getFilePath(sortedByFilePath[0]).length;
        const nameWidth = Math.max(longestSymbol, 'Name'.length);
        const locationWidth = Math.max(longestFilePath, 'Location'.length);

        lines.push(`| ${'Name'.padEnd(nameWidth)} | ${'Location'.padEnd(locationWidth)} | Severity |`);
        lines.push(`| :${'-'.repeat(nameWidth - 1)} | :${'-'.repeat(locationWidth - 1)} | :------- |`);
        for (const issue of sortedByFilePath) {
          lines.push(
            `| ${getSymbol(issue).padEnd(nameWidth)} | ${getFilePath(issue).padEnd(locationWidth)} | ${(issue.severity ?? '').padEnd(8)} |`
          );
        }
        lines.push('');
      }
    }
  }

  const hintRows = getConfigurationHintRows(options);
  if (hintRows.length > 0) {
    lines.push(`## Configuration hints (${hintRows.length})\n`);
    for (const row of hintRows) {
      lines.push(`- ${row.identifier}: ${row.message}`);
    }
    lines.push('');
  }

  write(lines.join('\n'));
};
