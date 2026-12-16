import { readFileSync } from 'node:fs';
import picomatch from 'picomatch';
import { debugLog } from './debug.ts';

/** @internal */
export function parseCodeowners(content: string) {
  const matchers = content
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#'))
    .map(rule => {
      const [path, ...tokens] = rule.split(/\s+/);
      // An inline comment (`*.js @owner # comment`) ends the list of owners
      const comment = tokens.findIndex(token => token.startsWith('#'));
      const owners = comment === -1 ? tokens : tokens.slice(0, comment);
      let glob = path.replace(/^!/, '').replace(/\/$/, '');
      if (path === '*') glob = '**';
      else if (glob.startsWith('/')) glob = glob.slice(1);
      else if (glob !== '*' && glob !== '**' && !glob.includes('/')) glob = `**/${glob}`;
      const patterns = glob === '*' || glob === '**' || glob.endsWith('/*') ? [glob] : [glob, `${glob}/**`];
      return { owners, match: picomatch(patterns, { dot: true }) };
    });

  return (filePath: string) => {
    for (const matcher of matchers.toReversed()) {
      if (matcher.match(filePath)) {
        return matcher.owners;
      }
    }
    return [];
  };
}

export function createOwnershipEngine(filePath: string) {
  try {
    const content = readFileSync(filePath, 'utf8');
    return parseCodeowners(content);
  } catch (error) {
    debugLog('*', `Failed to load codeowners file from ${filePath}`);
    throw error;
  }
}
