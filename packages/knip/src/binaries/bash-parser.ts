import { type Command, forEachChild, parse, type Script, type Statement, type SyntaxNode } from 'unbash';
import type { FromArgs, GetInputsFromScriptsOptions, ScriptArg } from '../types/config.ts';
import { debugLogObject } from '../util/debug.ts';
import type { Input } from '../util/input.ts';
import { extractBinary } from '../util/modules.ts';
import { relative } from '../util/path.ts';
import { truncate } from '../util/string.ts';
import { isScriptExpansion } from '../util/scripts.ts';
import { getDependenciesFromCommand } from './command.ts';
import { toForwardedScript } from './plugins.ts';

export const getDependenciesFromScript = (script: string, options: GetInputsFromScriptsOptions): Input[] => {
  if (!script) return [];

  // Helper for recursive calls; Word args re-serialize from their raw text, string args are script fragments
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
      if (node.type === 'Command') inputs.push(...processCommand(node));
      if (isScriptExpansion(node)) {
        if (node.script) inputs.push(...processScript(node.script));
        options = parentOptions;
      } else if (
        options.configArgsByPlugin &&
        (node.type === 'Subshell' ||
          node.type === 'Function' ||
          node.type === 'Coproc' ||
          (node.type === 'Pipeline' && node.operators.length > 0) ||
          (node.type === 'Statement' && node.background))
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
    const name = node.name?.value;
    if (options.configArgsByPlugin && (name === 'cd' || name === 'pushd' || name === 'popd')) {
      // The script parser doesn't resolve shell directory changes, so later config arguments have no reliable cwd.
      options = { ...options, configArgsByPlugin: undefined };
    }
    if (definedFunctions.size && node.name && definedFunctions.has(extractBinary(node.name.value))) return [];

    return getDependenciesFromCommand(node, { ...options, fromArgs }, fromWords);
  };

  try {
    const parsed = parse(script);
    if (!parsed.commands) return [];
    return processScript(parsed);
  } catch (error) {
    const msg = `Warning: failed to parse and ignoring script in ${relative(options.cwd, options.containingFilePath)} (${truncate(script, 30)})`;
    debugLogObject('*', msg, error);
    return [];
  }
};
