import { type Command, forEachChild, parse, type Script, type Statement, type SyntaxNode } from 'unbash';
import type { FromArgs, GetInputsFromScriptsOptions, ScriptArg } from '../types/config.ts';
import { debugLogObject } from '../util/debug.ts';
import { isDirectory, isFile } from '../util/fs.ts';
import { type Input, isBinary } from '../util/input.ts';
import { extractBinary } from '../util/modules.ts';
import { dirname, relative, resolveCwd, toAbsolute } from '../util/path.ts';
import { truncate } from '../util/string.ts';
import { getCommandWords, isScriptExpansion } from '../util/scripts.ts';
import { getDependenciesFromCommand } from './command.ts';
import { toForwardedScript } from './plugins.ts';
import { isPackageManager } from './resolvers/index.ts';

// The scripts and dependencies of a package that isn't a workspace, or of a directory that isn't there, are unknown
const isUnknownPackage = (dir: string, { getManifest }: GetInputsFromScriptsOptions) =>
  getManifest(dir) === getManifest(dirname(dir)) && (isFile(dir, 'package.json') || !isDirectory(dir));

const getLiteralDir = (node: Command) => {
  const [word, more] = getCommandWords(node);
  if (word && !more && !word.parts && !/^[-~]/.test(word.value)) return word.value;
};

export const getDependenciesFromScript = (script: string, options: GetInputsFromScriptsOptions): Input[] => {
  if (!script) return [];

  const { cwd: scriptCwd, manifest: scriptManifest } = options;

  const fromArgs: FromArgs = (args, opts): Input[] => {
    if (args.length === 0) return [];
    return getDependenciesFromScript(toForwardedScript(args), {
      ...options,
      isForwardedArgs: false,
      ...opts,
    });
  };

  const fromWords = (args: ScriptArg[], opts: GetInputsFromScriptsOptions): Input[] =>
    getDependenciesFromScript(toForwardedScript(args), opts);

  const definedFunctions = new Set<string>();
  const collectFunctionNames = (statements: readonly Statement[]): void => {
    for (const stmt of statements) if (stmt.command.type === 'Function') definedFunctions.add(stmt.command.name.text);
  };

  // Substitution scripts (in words, redirects, heredocs, arithmetic) are processed as scripts of their own
  const processScript = (s: Script): Input[] => {
    collectFunctionNames(s.commands);
    const inputs: Input[] = [];
    const visit = (node: SyntaxNode) => {
      const parentOptions = options;
      if (node.type === 'Command') {
        inputs.push(...processCommand(node));
        changeDirectory(node);
      }
      if (isScriptExpansion(node)) {
        if (node.script) inputs.push(...processScript(node.script));
        options = parentOptions;
      } else if (
        node.type === 'Subshell' ||
        node.type === 'Function' ||
        node.type === 'Coproc' ||
        (node.type === 'Pipeline' && node.operators.length > 0) ||
        (node.type === 'Statement' && node.background)
      ) {
        forEachChild(node, child => {
          visit(child);
          options = parentOptions;
        });
      } else forEachChild(node, visit);
    };
    visit(s);
    return inputs;
  };

  const processCommand = (node: Command): Input[] => {
    if (definedFunctions.size && node.name && definedFunctions.has(extractBinary(node.name.value))) return [];

    const inputs = getDependenciesFromCommand(node, { ...options, fromArgs }, fromWords);
    const isRunner = node.name !== undefined && isPackageManager(extractBinary(node.name.value));
    if (isRunner) {
      for (const input of inputs) {
        if (isBinary(input) && isUnknownPackage(input.dir ?? options.cwd, options)) input.optional = true;
      }
    }
    if (options.cwd !== scriptCwd) {
      for (const input of inputs) {
        if (isRunner || !isBinary(input)) input.dir ??= options.cwd;
        else if (input.dir === options.cwd) input.dir = scriptCwd;
      }
    }
    return inputs;
  };

  const changeDirectory = (node: Command) => {
    if (options.isUnknownCwd) return;
    const name = node.name?.value;
    const literalDir = name === 'cd' ? getLiteralDir(node) : undefined;
    if (literalDir) {
      const cwd = resolveCwd(toAbsolute(literalDir, options.cwd));
      options = { ...options, cwd, manifest: options.getManifest(cwd) ?? scriptManifest, manifestDir: undefined };
    } else if (name === 'cd' || name === 'pushd' || name === 'popd') {
      options = { ...options, configArgsByPlugin: undefined, isUnknownCwd: true };
    }
  };

  try {
    const parsed = parse(script.replace(/\r\n/g, '\n'));
    if (!parsed.commands) return [];
    return processScript(parsed);
  } catch (error) {
    const msg = `Warning: failed to parse and ignoring script in ${relative(scriptCwd, options.containingFilePath)} (${truncate(script, 30)})`;
    debugLogObject('*', msg, error);
    return [];
  }
};
