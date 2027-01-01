import { SCRIPT_INTERPOLATION } from '../constants.ts';
import type { GetInputsFromScripts } from '../types/config.ts';
import { fromBinary, type Input, isBinary, isDependency } from '../util/input.ts';
import { timerify } from '../util/Performance.ts';
import { getDependenciesFromScript } from './bash-parser.ts';

const getInputsFromScripts: GetInputsFromScripts = (npmScripts, options) => {
  const results =
    typeof npmScripts === 'string'
      ? getDependenciesFromScript(npmScripts, options)
      : Array.isArray(npmScripts) || npmScripts instanceof Set
        ? Array.from(npmScripts).flatMap(script => getDependenciesFromScript(script, options))
        : Object.entries(npmScripts).flatMap(([name, script]) =>
            getDependenciesFromScript(script, {
              ...options,
              activeScript: { name, dir: options.manifestDir ?? options.cwd },
            })
          );
  const inputs = new Set<Input>();

  for (const input of results) {
    if (!input.specifier) continue;
    if (input.specifier.startsWith('$') || input.specifier.includes(SCRIPT_INTERPOLATION)) continue;
    if (isDependency(input) && input.specifier.startsWith('http')) continue;
    if (isBinary(input) && !/^\b/.test(fromBinary(input))) continue;
    inputs.add(input);
  }

  return Array.from(inputs);
};

export const _getInputsFromScripts = timerify(getInputsFromScripts);
