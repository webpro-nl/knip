import { ISSUE_TYPE_TITLE } from '../constants.ts';
import type { Entries } from '../types/entries.ts';
import type { InternalReporterOptions, Issue, IssueSeverity, IssueType, Report } from '../types/issues.ts';
import { toPosix, toRelative } from '../util/path.ts';
import { version } from '../version.ts';
import { getHintsWithMessage } from './util/configuration-hints.ts';
import { flattenIssues, getIssueDescription } from './util/util.ts';

const schema = 'https://docs.oasis-open.org/sarif/sarif/v2.1.0/errata01/os/schemas/sarif-schema-2.1.0.json';

type Level = 'error' | 'warning' | 'note';
type ProblemSeverity = 'error' | 'warning' | 'recommendation';

const getLevel = (severity?: IssueSeverity): Level =>
  severity === 'error' ? 'error' : severity === 'warn' ? 'warning' : 'note';

const getProblemSeverity = (severity?: IssueSeverity): ProblemSeverity =>
  severity === 'error' ? 'error' : severity === 'warn' ? 'warning' : 'recommendation';

const getRuleId = (type: IssueType) => `knip/${type}`;

const getRule = (id: string, name: string, title: string, helpUri: string, severity?: IssueSeverity) => ({
  id,
  name,
  shortDescription: { text: title },
  helpUri,
  defaultConfiguration: { level: getLevel(severity) },
  properties: { 'problem.severity': getProblemSeverity(severity) },
});

const getUri = (filePath: string, cwd: string) =>
  toPosix(toRelative(filePath, cwd))
    .split('/')
    .map(segment => encodeURIComponent(segment))
    .join('/');

const getLocation = ({ filePath, line, col, symbol }: Issue, cwd: string) => ({
  physicalLocation: {
    artifactLocation: { uri: getUri(filePath, cwd) },
    ...(line !== undefined && {
      region: {
        startLine: Math.max(line, 1),
        ...(col !== undefined && {
          startColumn: Math.max(col, 1),
          endColumn: Math.max(col, 1) + Math.max(symbol.length, 1),
        }),
      },
    }),
  },
});

const sortByLocation = (a: Issue, b: Issue) =>
  a.filePath.localeCompare(b.filePath) ||
  (a.line ?? 0) - (b.line ?? 0) ||
  (a.col ?? 0) - (b.col ?? 0) ||
  a.symbol.localeCompare(b.symbol);

export default (options: InternalReporterOptions) => {
  const { report, issues, cwd, isTreatConfigHintsAsErrors, write } = options;
  const groups: { type: IssueType; issues: Issue[] }[] = [];

  for (const [type, isReportType] of Object.entries(report) as Entries<Report>) {
    if (!isReportType) continue;
    const issuesForType = flattenIssues(issues[type]).sort(sortByLocation);
    if (issuesForType.length > 0) groups.push({ type, issues: issuesForType });
  }

  const rules = groups.map(({ type, issues }) =>
    getRule(getRuleId(type), type, ISSUE_TYPE_TITLE[type], 'https://knip.dev/reference/issue-types', issues[0].severity)
  );

  const results = groups.flatMap(({ type, issues }, ruleIndex) =>
    issues.map(issue => ({
      ruleId: getRuleId(type),
      ruleIndex,
      level: getLevel(issue.severity),
      message: { text: getIssueDescription(issue) },
      locations: [getLocation(issue, cwd)],
    }))
  );

  const hints = getHintsWithMessage(options);
  if (hints.length > 0) {
    const ruleId = 'knip/configurationHints';
    const severity = isTreatConfigHintsAsErrors ? 'error' : undefined;
    const level = getLevel(severity);
    const ruleIndex = rules.length;
    const helpUri = 'https://knip.dev/reference/configuration-hints';
    rules.push(getRule(ruleId, 'configurationHints', 'Configuration hints', helpUri, severity));
    for (const { filePath, name, message } of hints) {
      results.push({
        ruleId,
        ruleIndex,
        level,
        message: { text: `${message}: ${name}` },
        locations: [{ physicalLocation: { artifactLocation: { uri: getUri(filePath, cwd) } } }],
      });
    }
  }

  const output = JSON.stringify({
    $schema: schema,
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: 'knip',
            version,
            semanticVersion: version,
            informationUri: 'https://knip.dev',
            rules,
          },
        },
        results,
      },
    ],
  });

  write(output);
};
