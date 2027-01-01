import type { Entries } from '../types/entries.ts';
import type { InternalReporterOptions, Issue } from '../types/issues.ts';
import { getConfigurationHintLines, getConfigurationHintRows } from './util/configuration-hints.ts';
import { flattenIssues, getColoredTitle, getIssueLine, getIssueTypeTitle } from './util/util.ts';

const getIssueRecordLines = (issues: Issue[], cwd: string) => {
  const sortedByFilePath = issues.sort((a, b) => (a.filePath > b.filePath ? 1 : -1));
  return sortedByFilePath.map(issue => getIssueLine(issue, cwd));
};

export default (options: InternalReporterOptions) => {
  const { report, issues, isShowProgress, cwd, write } = options;
  const lines: string[] = [];
  let totalIssues = 0;

  for (const [reportType, isReportType] of Object.entries(report) as Entries<typeof report>) {
    if (isReportType) {
      const title = getIssueTypeTitle(reportType);
      const issuesForType =
        reportType === 'duplicates'
          ? flattenIssues(issues[reportType])
          : Object.values(issues[reportType])
              .filter(issues => Object.keys(issues).length > 0)
              .map(issues => {
                const items = Object.values(issues);
                return { ...items[0], symbols: items };
              });

      if (issuesForType.length > 0) {
        title && lines.push(getColoredTitle(title, issuesForType.length));
        lines.push(...getIssueRecordLines(issuesForType, cwd));
      }

      totalIssues = totalIssues + issuesForType.length;
    }
  }

  const hintRows = getConfigurationHintRows(options);

  if (hintRows.length > 0) {
    lines.push(getColoredTitle('Configuration hints', hintRows.length));
    lines.push(...getConfigurationHintLines(hintRows));
  } else if (totalIssues === 0 && isShowProgress) {
    lines.push('✂️  Excellent, Knip found no issues.');
  }

  write(lines.join('\n'));
};
