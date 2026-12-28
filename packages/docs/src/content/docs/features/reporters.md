---
title: Reporters & Preprocessors
description: Knip's built-in reporters (including the shape of `knip --reporter json` for scripts, CI and coding agents), plus custom reporters and preprocessors.
---

## Built-in Reporters

Knip provides the following built-in reporters:

- [`codeclimate`][1]
- [`codeowners`][2]
- `compact`
- [`cycles`][3]
- [`disclosure`][4]
- [`github-actions`][5]
- [`json`][6]
- [`markdown`][7]
- [`sarif`][8]
- `symbols` (default)

Example usage:

```sh
knip --reporter compact
```

### Writing to a file

Reporters write to `stdout` by default. Use [`--output-file`][9] to write the
output of a reporter to a file instead:

```sh
knip --reporter sarif --output-file knip.sarif
```

Combine multiple reporters and prefix each path with the reporter name, for
example to keep the default report in the terminal while writing a JSON report
for other tools:

```sh
knip --reporter symbols --reporter json --output-file json=knip.json
```

Reporters without an `--output-file` keep writing to `stdout`. Files are written
without ANSI color codes. Parent directories are created if they don't exist.

### CodeClimate

The built-in `codeclimate` reporter generates output in the Code Climate Report
JSON format. Example usage:

```text
$ knip --reporter codeclimate

[
  {
    "type": "issue",
    "check_name": "Unused exports",
    "description": "isUnused",
    "categories": ["Bug Risk"],
    "location": {
      "path": "path/to/file.ts",
      "positions": {
        "begin": {
          "line": 6,
          "column": 1
        }
      }
    },
    "severity": "major",
    "fingerprint": "e9789995c1fe9f7d75eed6a0c0f89e84"
  }
]
```

### CODEOWNERS

When a `.github/CODEOWNERS` file exists, each entry gains an `owners` array.
Point the reporter at a different path through [`--reporter-options`][10]:

```sh
knip --reporter json --reporter-options '{"codeowners":"docs/CODEOWNERS"}'
```

### Cycles

A verbose, multi-line tree view of [circular dependencies][11]. Each file path
is suffixed with the location of the import that continues the cycle. Each edge
shows the import kind and specifier, descends one file per level, and closes
(`↩`) back to the file it started from.

Use `--cycles` to report only circular dependencies and `--reporter cycles` to
display them as a tree:

```text
$ knip --cycles --reporter cycles

Circular dependencies (1)

src/core/i18n/handler.ts:5:10
└── import ../../i18n → src/i18n/index.ts:1:28
    └── import ./middleware → src/i18n/middleware.ts:3:15
        └── re-export ../core/i18n/handler → src/core/i18n/handler.ts:5:10 ↩
```

Knip reports the shortest cycle path through each import that is part of a
cycle. This is not an exhaustive list of every possible simple cycle in a cyclic
subgraph, because that can produce a noisy and very large report. If the same
file participates in multiple distinct reported paths, each path is shown
separately. A path starts at the file that sorts first by file path, skipping
ignored files.

Use [`cycles.allow`][12] to accept known cycle paths.

Dynamic imports are ignored by default because they are commonly used to avoid
synchronous circular loads. Set [`cycles.dynamicImports`][12] to include them.
Repeated starting imports are grouped under one heading.

For one line per cycle path, use `knip --cycles` with the default reporter. To
report unused code as well, [combine the issue-type shorthands][13].

Cycles are warnings by default. Set `"rules": { "cycles": "error" }` to make
reported cycles cause a non-zero exit code.

### Disclosure

This reporter is useful for sharing large reports. Groups of issues are rendered
in a closed state initially. The reporter renders this:

````text
$ knip --reporter disclosure

<details>
<summary>Unused files (2)</summary>

```
unused.ts
dangling.js
```

</details>

<details>
<summary>Unused dependencies (2)</summary>

```
my-package     package.json:17:5
unused-dep     package.json:20:5
```

</details>
````

The above can be copy-pasted where HTML and Markdown is supported, such as a
GitHub issue or pull request, and renders like so:

<details>
  <summary>Unused files (2)</summary>

```
unused.ts
dangling.js
```

</details>

<details>
  <summary>Unused dependencies (2)</summary>

```
my-package     package.json:17:5
unused-dep     package.json:20:5
```

</details>

### GitHub Actions

Use the GitHub Actions reporter in a workflow for annotations in pull requests.
Example usage:

```sh
knip --reporter github-actions
```

Changed files in pull requests will now contain inline annotations for lint
findings.

### JSON

The `json` reporter prints machine-readable results for scripts, CI, and tools
(including coding agents) to consume:

```sh
knip --reporter json
```

Output is one line of JSON. Formatted here for readability:

```json
{
  "issues": [
    {
      "file": "src/legacy.ts",
      "files": [{ "name": "src/legacy.ts" }]
    },
    {
      "file": "src/math.ts",
      "exports": [{ "name": "factorial", "line": 12, "col": 14, "pos": 256 }],
      "types": [{ "name": "Radians", "line": 20, "col": 13, "pos": 410 }]
    },
    {
      "file": "package.json",
      "dependencies": [{ "name": "lodash" }],
      "unlisted": [{ "name": "rimraf" }]
    }
  ],
  "suppressed": [],
  "configurationHints": []
}
```

The top level has three arrays: `issues`, `suppressed` and `configurationHints`.
Each element of `issues` groups every issue found in one file:

| Field        | Type         | Notes                                               |
| :----------- | :----------- | :-------------------------------------------------- |
| `file`       | `string`     | Path relative to the working directory              |
| `owners`     | `{ name }[]` | Code owners, only when a `CODEOWNERS` file is found |
| _issue type_ | array        | One key per enabled issue type (see below)          |

Each entry carries a key for **every enabled [issue type][11]**, so the keys are
the same across entries. An array is empty when that file has no issues of that
type. Drop a type's key by disabling it with [filters or rules][13].

`suppressed` uses the same shape and holds the issues kept out of `issues` by
the [suppressions file][14]. It is empty when there is no such file. Use it to
track how much known debt is left, per file or per issue type.

Issue-type items are objects with position info:

| Field       | Type      | Notes                                          |
| :---------- | :-------- | :--------------------------------------------- |
| `name`      | `string`  | The unused symbol, dependency, file, or import |
| `namespace` | `string?` | Set for namespace members                      |
| `line`      | `number?` | 1-based line                                   |
| `col`       | `number?` | 1-based column                                 |
| `pos`       | `number?` | Character offset                               |

See [Issue types][11] for the full set of issue-type keys.

`configurationHints` holds the [configuration hints][15]. It is always empty with
`--no-config-hints` or `--production`:

| Field     | Type     | Notes                                                         |
| :-------- | :------- | :------------------------------------------------------------ |
| `type`    | `string` | Kind of hint, such as `ignoreDependencies`                    |
| `name`    | `string` | The dependency, pattern or workspace it is about              |
| `file`    | `string` | Configuration file, relative to the current working directory |
| `message` | `string` | What to change                                                |

For a typed object instead of JSON to parse, write a [custom reporter][16].
Coding agents can also call Knip through the [MCP server][17], which returns
structured results and configuration hints directly.

### SARIF

The `sarif` reporter emits [SARIF 2.1.0][18] for code-scanning integrations:

```sh
knip --reporter sarif --output-file knip.sarif
```

For example, upload the report to GitHub Code Scanning after installing project
dependencies:

```yaml
permissions:
  contents: read
  security-events: write

steps:
  - uses: actions/checkout@v4
  - run: pnpm exec knip --reporter sarif --output-file knip.sarif
  - if: always()
    uses: github/codeql-action/upload-sarif@v4
    with:
      sarif_file: knip.sarif
```

The upload step runs even when Knip finds issues and exits non-zero. GitHub Code
Scanning availability for private repositories depends on the repository's
GitHub Code Security plan.

### Markdown

The built-in `markdown` reporter output is meant to be saved to a Markdown file.
This allows following the changes in issues over time. It reports issues in
Markdown tables separated by issue types as headings, for example:

```md
# Knip report

## Unused files (1)

- src/unused.ts

## Unlisted dependencies (2)

| Name            | Location          | Severity |
| :-------------- | :---------------- | :------- |
| unresolved      | src/index.ts:8:23 | error    |
| @org/unresolved | src/index.ts:9:23 | error    |

## Unresolved imports (1)

| Name         | Location           | Severity |
| :----------- | :----------------- | :------- |
| ./unresolved | src/index.ts:10:12 | error    |
```

## Custom Reporters

When the provided built-in reporters are not sufficient, a custom local reporter
can be implemented or an external reporter can be used. Multiple reporters can
be used at once by repeating the `--reporter` argument.

The results are passed to the function from its default export and can be used
to write issues to `stdout`, a JSON or CSV file, or sent to a service. It
supports a local JavaScript or TypeScript file or an external dependency.

### Local

The default export of the reporter should be a function with this interface:

```ts
type Reporter = (options: ReporterOptions) => void;

type ReporterOptions = {
  report: Report;
  issues: Issues;
  counters: Counters;
  configurationHints: ConfigurationHints;
  isDisableConfigHints: boolean;
  isTreatConfigHintsAsErrors: boolean;
  cwd: string;
  isProduction: boolean;
  isShowProgress: boolean;
  options: string;
  write?: (output: string) => void;
};
```

The data can then be used to write issues to `stdout`, a JSON or CSV file, or
sent to a service.

Here's a most minimal reporter example:

```ts title="./my-reporter.ts"
import type { Reporter } from 'knip';

const reporter: Reporter = function (options) {
  console.log(options.issues);
  console.log(options.counters);
};

export default reporter;
```

Use `options.write` instead of `console.log` to support [`--output-file`][9]. It
writes to `stdout` by default, and to the file when one is configured. Output
from `console.log` is not redirected. Knip always passes `write` to reporters.
It's optional in the type so existing code that builds a `ReporterOptions`
object keeps compiling:

```ts title="./my-reporter.ts"
import type { Reporter } from 'knip';

const reporter: Reporter = function (options) {
  options.write?.(JSON.stringify(options.counters));
};

export default reporter;
```

Example usage:

```sh
knip --reporter ./my-reporter.ts
```

### External

Pass `--reporter [pkg-name]` to use an external reporter. The default exported
function of the `main` script (default: `index.js`) will be invoked with the
`ReporterOptions`, just like a local reporter.

## Preprocessors

A preprocessor is a function that runs after the analysis is finished. It
receives the results from the analysis and should return data in the same
shape/structure (unless you pass it to only your own reporter).

The data goes through the preprocessors before the final data is passed to the
reporters. There are no built-in preprocessors. Just like reporters, use e.g.
`--preprocessor ./my-preprocessor` from the command line (can be repeated).

The default export of the preprocessor should be a function with this interface:

```ts
type Preprocessor = (options: ReporterOptions) => ReporterOptions;
```

Like reporters, you can use local JavaScript or TypeScript files and external
npm packages as preprocessors.

Example preprocessor:

```ts title="./preprocess.ts"
import type { Preprocessor } from 'knip';

const preprocess: Preprocessor = function (options) {
  // modify options.issues and options.counters
  return options;
};

export default preprocess;
```

Example usage:

```sh
knip --preprocessor ./preprocess.ts
```

Preprocessors can also be configured in the Knip configuration file:

```json title="knip.json"
{
  "preprocessor": "./preprocess.ts"
}
```

[1]: #codeclimate
[2]: #codeowners
[3]: #cycles
[4]: #disclosure
[5]: #github-actions
[6]: #json
[7]: #markdown
[8]: #sarif
[9]: ../reference/cli.md#--output-file-reporterpath
[10]: ../reference/cli.md#--reporter-options-json
[11]: ../reference/issue-types.md
[12]: ../reference/configuration.md#cycles
[13]: ./rules-and-filters.md
[14]: ./bulk-suppressions.md
[15]: ../reference/configuration-hints.md
[16]: #custom-reporters
[17]: ../reference/integrations.md
[18]: https://docs.oasis-open.org/sarif/sarif/v2.1.0/sarif-v2.1.0.html
