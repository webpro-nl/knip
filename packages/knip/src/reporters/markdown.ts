import type { Entries } from '../types/entries.ts';
import type { InternalReporterOptions, Issue } from '../types/issues.ts';
import { relative } from '../util/path.ts';
import { getHintsWithMessage } from './util/configuration-hints.ts';
import { flattenIssues, getIssueTypeTitle } from './util/util.ts';

export default (options: InternalReporterOptions) => {
  const { report, issues, cwd, write } = options;
  const lines: string[] = ['# Knip report\n'];

  const getFilePath = (issue: Issue) => {
    if (!(issue.line && issue.col)) return relative(cwd, issue.filePath);
    return `${relative(cwd, issue.filePath)}:${issue.line}:${issue.col}`;
  };
  const escapePipes = (text: string) => text.replaceAll('|', '\\|');
  const getSymbol = (issue: Issue) => escapePipes(issue.symbol);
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

  const hints = getHintsWithMessage(options);
  if (hints.length > 0) {
    lines.push(`## Configuration hints (${hints.length})\n`);
    const rows: [string, string][] = [];
    let nameWidth = 'Name'.length;
    let messageWidth = 'Message'.length;
    for (const hint of hints) {
      const name = escapePipes(hint.name);
      const message = escapePipes(hint.message);
      nameWidth = Math.max(nameWidth, name.length);
      messageWidth = Math.max(messageWidth, message.length);
      rows.push([name, message]);
    }

    lines.push(`| ${'Name'.padEnd(nameWidth)} | ${'Message'.padEnd(messageWidth)} |`);
    lines.push(`| :${'-'.repeat(nameWidth - 1)} | :${'-'.repeat(messageWidth - 1)} |`);
    for (const [name, message] of rows) {
      lines.push(`| ${name.padEnd(nameWidth)} | ${message.padEnd(messageWidth)} |`);
    }
    lines.push('');
  }

  write(lines.join('\n'));
};
