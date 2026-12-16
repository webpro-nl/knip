import type { ParsedArgs } from '../util/parse-args.ts';
import type { Input } from '../util/input.ts';
import type { Manifest } from '../util/package-json.ts';

export type ConfigArg = boolean | (string | [string, (id: string) => string])[];

export type Args = {
  /**
   * Default executables for the dependency (e.g. typescript has `["tsc"]`)
   *
   * @default plugin name (e.g. eslint has `eslint` executable)
   */
  binaries?: string[];

  /**
   * Add first positional argument as entry point(s), or a function that returns the positional arguments to add
   *
   * @example positional: parsed => (parsed.eval === undefined ? parsed._.slice(0, 1) : [])
   *
   * @default undefined
   */
  positional?: boolean | ((parsed: ParsedArgs) => string[]);

  /**
   * Mark arguments as string
   *
   * @default undefined
   */
  string?: string[];

  /**
   * Mark arguments as boolean, or `true` to treat every argument not marked as string as boolean (e.g. Node.js)
   *
   * @default undefined
   */
  boolean?: string[] | true;

  /**
   * Stop parsing options at the first positional argument, the rest belongs to it (e.g. `node [options] script.js`)
   *
   * @default undefined
   */
  stopEarly?: boolean;

  /**
   * Define aliases (e.g. `{ require: ["r"] }`)
   * Using `nodeImportArgs: true` will set those automatically
   *
   * @default undefined
   */
  alias?: Record<string, string[]>;

  /**
   * Arguments to resolve to a dependency or entry file path.
   *
   * @example `resolve: ["plugin"]` for `program --plugin package`
   * @default undefined
   */
  resolve?: string[];

  /**
   * Resolve values for the following arguments: `-r --require --import --loader --experimental-loader --test-reporter`
   * Shorthand for `resolve` with `alias`
   *
   * @example nodeImportArgs: true
   * @default undefined
   */
  nodeImportArgs?: boolean;

  /**
   * Define arguments that contain config file path.
   * Usually you'll want to set aliases too. Use `true` for shorthand to set `alias` + `string` + `config`
   *
   * @example `config: ["p"]` for e.g. `tsc -p tsconfig.lib.json`
   *
   * @example `config: true` for e.g. `tsup --config tsup.client.json`
   *
   * @default undefined
   */
  config?: ConfigArg;

  /** Pass invocations found in package scripts to the plugin's config resolver. */
  passToConfig?: boolean;

  /**
   * Modify or filter arguments before parsing.
   *
   * @default undefined
   */
  args?: (args: string[]) => string[];

  /**
   * Parse return value as script.
   * Can be a function that returns an array of string (or a string to parse as shell script text),
   * or an array of strings and those values will be parsed as scripts (recursion)
   *
   * @example fromArgs: ["exec"] and `nodemon --exec "node index.js"` to also parse `node index.js`
   *
   * @example fromArgs: spawningArgs
   *           and `dotenv KEY=value -- program index.js` to also parse script starting from first positional: `program index.js`
   *
   * @example fromArgs: (parsed: ParsedArgs, args: string[]) => args.join(' ');
   *           and `cross-env-shell "node a.js && node b.js"` to parse both commands
   *
   * @default undefined
   */
  fromArgs?: string[] | ((parsed: ParsedArgs, args: string[], options: { cwd: string }) => string[] | string);

  /**
   * Return inputs from parsed arguments
   *
   * @example resolveInputs: (parsed: ParsedArgs) => parsed['flag'] ? [toDependency('dependency'] : []
   *
   * @default undefined
   */
  resolveInputs?: (parsed: ParsedArgs, options: { cwd: string; args: string[]; manifest: Manifest }) => Input[];
};
